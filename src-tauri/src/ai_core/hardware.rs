use std::fs;
use std::path::{Path, PathBuf};

use crate::ai_core::types::{
    AI_HARDWARE_SCHEMA_VERSION, CpuInfo, GpuAdapter, GpuAdapterType, HardwareDetectTrigger,
    HardwareProfile, LiveResourceSnapshot, NpuInfo, RamInfo, StorageInfo,
};
use crate::time_util::now_utc_iso_millis as now_iso_utc;

const PROFILE_FILE_NAME: &str = "hardware-profile.json";

/// Strictly enforces Section 4.1 Hardware Detection Lifecycle:
/// Full hardware detection runs ONLY when:
/// 1. First run (profile missing),
/// 2. App version updated since last scan,
/// 3. Explicit user manual redetect command,
/// 4. Existing profile is corrupted, unreadable, or incompatible schema version.
pub fn load_or_detect_hardware(
    ai_dir: &Path,
    app_version: &str,
    force_manual: bool,
) -> (HardwareProfile, bool) {
    let profile_path = ai_dir.join(PROFILE_FILE_NAME);
    let models_dir = ai_dir.join("blobs");

    if !force_manual && profile_path.exists() {
        match fs::read_to_string(&profile_path)
            .ok()
            .and_then(|raw| serde_json::from_str::<HardwareProfile>(&raw).ok())
        {
            Some(existing)
                if existing.schema_version == AI_HARDWARE_SCHEMA_VERSION
                    && existing.app_version == app_version
                    && existing.ram.total_mb > 0 =>
            {
                return (existing, false);
            }
            Some(existing) if existing.schema_version == AI_HARDWARE_SCHEMA_VERSION => {
                // Trigger 2: App updated since last scan
                let fresh =
                    detect_hardware_now(&models_dir, app_version, HardwareDetectTrigger::AppUpdate);
                let _ = save_hardware_profile_atomic(&profile_path, &fresh);
                return (fresh, true);
            }
            _ => {
                // Trigger 4: Corrupted / unreadable / incompatible schema
                let fresh = detect_hardware_now(
                    &models_dir,
                    app_version,
                    HardwareDetectTrigger::CorruptedRecovery,
                );
                let _ = save_hardware_profile_atomic(&profile_path, &fresh);
                return (fresh, true);
            }
        }
    }

    let trigger = if force_manual {
        HardwareDetectTrigger::Manual
    } else {
        HardwareDetectTrigger::FirstRun
    };
    let fresh = detect_hardware_now(&models_dir, app_version, trigger);
    let _ = save_hardware_profile_atomic(&profile_path, &fresh);
    (fresh, true)
}

pub fn save_hardware_profile_atomic(path: &Path, profile: &HardwareProfile) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut tmp_os = path.as_os_str().to_os_string();
    tmp_os.push(format!(
        ".tmp-{}-{}",
        std::process::id(),
        uuid::Uuid::new_v4().simple()
    ));
    let tmp = PathBuf::from(tmp_os);
    let json = serde_json::to_string_pretty(profile)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    fs::write(&tmp, json)?;
    if fs::rename(&tmp, path).is_err() {
        let copy_res = fs::copy(&tmp, path);
        let _ = fs::remove_file(&tmp);
        copy_res?;
    }
    Ok(())
}

/// Lightweight live resource check (RAM + free disk) without triggering a full hardware scan.
pub fn sample_live_resources(models_dir: &Path) -> LiveResourceSnapshot {
    let (_total_ram, avail_ram) = query_memory_mb();
    let free_disk = query_free_disk_mb(models_dir);
    LiveResourceSnapshot {
        available_ram_mb: avail_ram,
        free_disk_mb: free_disk,
        checked_at: now_iso_utc(),
    }
}

pub fn detect_hardware_now(
    models_dir: &Path,
    app_version: &str,
    trigger: HardwareDetectTrigger,
) -> HardwareProfile {
    let mut sources = Vec::new();
    let mut unknown_fields = Vec::new();

    let cpu = detect_cpu(&mut sources, &mut unknown_fields);
    let (total_ram_mb, _avail_mb) = query_memory_mb();
    if total_ram_mb == 0 {
        unknown_fields.push("ram.total_mb".to_string());
    } else {
        sources.push("Win32:GlobalMemoryStatusEx".to_string());
    }

    let gpus = detect_gpus(&mut sources, &mut unknown_fields);
    let has_discrete = gpus
        .iter()
        .any(|g| g.adapter_type == GpuAdapterType::Discrete && g.dedicated_vram_mb >= 1024);

    // Conservative OS & app reserve so AI never starves Windows or Agendamea UI.
    let os_reserve_mb = if total_ram_mb >= 32_768 {
        4_096
    } else if total_ram_mb >= 16_384 {
        3_072
    } else if total_ram_mb >= 8_192 {
        2_048
    } else {
        1_536
    };
    let usable_mb = total_ram_mb.saturating_sub(os_reserve_mb);
    let unified_memory = !has_discrete
        && gpus
            .iter()
            .any(|g| g.adapter_type == GpuAdapterType::Integrated);

    let npu = detect_npu(&mut unknown_fields);

    let _ = fs::create_dir_all(models_dir);
    let free_disk_mb = query_free_disk_mb(models_dir);
    let writable = probe_dir_writable(models_dir);
    sources.push("Win32:GetDiskFreeSpaceExW".to_string());

    let mut available_runtimes = vec![
        "llama_cpp_cpu".to_string(),
        "whisper_cpp_cpu".to_string(),
        "sherpa_onnx_cpu".to_string(),
    ];
    if gpus.iter().any(|g| g.backends.iter().any(|b| b == "cuda")) {
        available_runtimes.push("llama_cpp_cuda".to_string());
        available_runtimes.push("whisper_cpp_cuda".to_string());
    }
    if gpus
        .iter()
        .any(|g| g.backends.iter().any(|b| b == "vulkan"))
    {
        available_runtimes.push("llama_cpp_vulkan".to_string());
        available_runtimes.push("whisper_cpp_vulkan".to_string());
    }
    if gpus
        .iter()
        .any(|g| g.backends.iter().any(|b| b == "directml"))
    {
        available_runtimes.push("sherpa_onnx_directml".to_string());
    }

    let confidence = if unknown_fields.is_empty() {
        "high".to_string()
    } else if unknown_fields.len() <= 2 {
        "medium".to_string()
    } else {
        "low".to_string()
    };

    HardwareProfile {
        schema_version: AI_HARDWARE_SCHEMA_VERSION,
        app_version: app_version.to_string(),
        detected_at: now_iso_utc(),
        trigger,
        os: std::env::consts::OS.to_string(),
        os_version: detect_os_version(),
        arch: std::env::consts::ARCH.to_string(),
        cpu,
        ram: RamInfo {
            total_mb: total_ram_mb,
            os_reserve_mb,
            usable_mb,
            unified_memory,
        },
        gpus,
        npu,
        storage: StorageInfo {
            models_dir: models_dir.to_string_lossy().to_string(),
            free_disk_mb,
            writable,
        },
        available_runtimes,
        confidence,
        unknown_fields,
        sources,
    }
}

fn probe_dir_writable(dir: &Path) -> bool {
    let probe = dir.join(".agendamea-write-probe");
    if fs::write(&probe, b"ok").is_ok() {
        let _ = fs::remove_file(&probe);
        true
    } else {
        false
    }
}

fn detect_cpu(sources: &mut Vec<String>, unknown_fields: &mut Vec<String>) -> CpuInfo {
    let logical_cores = std::thread::available_parallelism()
        .map(|n| n.get() as u32)
        .unwrap_or(4);
    let physical_cores = (logical_cores / 2).max(1);

    #[cfg(any(target_arch = "x86", target_arch = "x86_64"))]
    let (avx, avx2, avx512, neon) = (
        std::arch::is_x86_feature_detected!("avx"),
        std::arch::is_x86_feature_detected!("avx2"),
        std::arch::is_x86_feature_detected!("avx512f"),
        false,
    );
    #[cfg(not(any(target_arch = "x86", target_arch = "x86_64")))]
    let (avx, avx2, avx512, neon) = (false, false, false, cfg!(target_arch = "aarch64"));

    sources.push("CPUID:std::arch".to_string());

    let model = query_cpu_brand_string().unwrap_or_else(|| {
        unknown_fields.push("cpu.model".to_string());
        "unknown".to_string()
    });
    if model != "unknown" {
        sources.push("Win32:Registry:CentralProcessor".to_string());
    }

    CpuInfo {
        model,
        arch: std::env::consts::ARCH.to_string(),
        physical_cores,
        logical_cores,
        avx,
        avx2,
        avx512,
        neon,
    }
}

fn detect_npu(unknown_fields: &mut Vec<String>) -> NpuInfo {
    // Do NOT infer NPU runtime usability merely from CPU marketing names (Section 4).
    unknown_fields.push("npu.runtime_support".to_string());
    NpuInfo {
        detected: false,
        name: "unknown".to_string(),
        supported_runtimes: Vec::new(),
        confidence: "unknown".to_string(),
    }
}

#[cfg(windows)]
fn query_cpu_brand_string() -> Option<String> {
    use windows::Win32::System::Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW};
    use windows::core::PCWSTR;

    let subkey: Vec<u16> = "HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0\0"
        .encode_utf16()
        .collect();
    let value_name: Vec<u16> = "ProcessorNameString\0".encode_utf16().collect();
    let mut buf = [0u16; 256];
    let mut bytes = (buf.len() * 2) as u32;

    let status = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            PCWSTR(subkey.as_ptr()),
            PCWSTR(value_name.as_ptr()),
            RRF_RT_REG_SZ,
            None,
            Some(buf.as_mut_ptr() as *mut _),
            Some(&mut bytes),
        )
    };
    if status.is_ok() {
        let len = (bytes as usize / 2).min(buf.len());
        let raw = String::from_utf16_lossy(&buf[..len]);
        let trimmed = raw.trim_matches('\0').trim().to_string();
        if !trimmed.is_empty() {
            return Some(trimmed);
        }
    }
    None
}

#[cfg(not(windows))]
fn query_cpu_brand_string() -> Option<String> {
    None
}

#[cfg(windows)]
pub fn detect_os_version() -> String {
    use windows::Win32::System::Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW};
    use windows::core::PCWSTR;

    let read_reg = |name: &str| -> Option<String> {
        let subkey: Vec<u16> = "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\0"
            .encode_utf16()
            .collect();
        let val: Vec<u16> = format!("{name}\0").encode_utf16().collect();
        let mut buf = [0u16; 128];
        let mut bytes = (buf.len() * 2) as u32;
        let status = unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(subkey.as_ptr()),
                PCWSTR(val.as_ptr()),
                RRF_RT_REG_SZ,
                None,
                Some(buf.as_mut_ptr() as *mut _),
                Some(&mut bytes),
            )
        };
        if status.is_ok() {
            let len = (bytes as usize / 2).min(buf.len());
            let s = String::from_utf16_lossy(&buf[..len])
                .trim_matches('\0')
                .trim()
                .to_string();
            if !s.is_empty() {
                return Some(s);
            }
        }
        None
    };

    let build = read_reg("CurrentBuildNumber").unwrap_or_else(|| "unknown".to_string());
    let display = read_reg("DisplayVersion").unwrap_or_default();
    let label = if build.parse::<u32>().unwrap_or(0) >= 22000 {
        "Windows 11"
    } else {
        "Windows 10"
    };
    if display.is_empty() {
        format!("{label} (Build {build})")
    } else {
        format!("{label} {display} (Build {build})")
    }
}

#[cfg(not(windows))]
pub fn detect_os_version() -> String {
    "unknown".to_string()
}

#[cfg(windows)]
fn query_memory_mb() -> (u64, u64) {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

    let mut stat = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    let ok = unsafe { GlobalMemoryStatusEx(&mut stat) }.is_ok();
    if ok {
        (
            stat.ullTotalPhys / (1024 * 1024),
            stat.ullAvailPhys / (1024 * 1024),
        )
    } else {
        (0, 0)
    }
}

#[cfg(not(windows))]
fn query_memory_mb() -> (u64, u64) {
    (8192, 4096)
}

#[cfg(windows)]
pub fn query_free_disk_mb(path: &Path) -> u64 {
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    use windows::core::PCWSTR;

    // Walk up ancestors until an existing directory is found (handles fresh installs where ai-core/blobs does not exist yet)
    let mut target = path.to_path_buf();
    while !target.exists() {
        let Some(parent) = target.parent() else {
            target = PathBuf::from("C:\\");
            break;
        };
        if parent.as_os_str().is_empty() {
            target = PathBuf::from("C:\\");
            break;
        }
        target = parent.to_path_buf();
    }
    let wide: Vec<u16> = target.as_os_str().encode_wide().chain(Some(0)).collect();
    let mut free_avail: u64 = 0;
    let ok =
        unsafe { GetDiskFreeSpaceExW(PCWSTR(wide.as_ptr()), Some(&mut free_avail), None, None) }
            .is_ok();
    if ok { free_avail / (1024 * 1024) } else { 0 }
}

#[cfg(not(windows))]
pub fn query_free_disk_mb(_path: &Path) -> u64 {
    20_480
}

#[cfg(windows)]
fn check_system_dll(name: &str) -> bool {
    use windows::Win32::Foundation::FreeLibrary;
    use windows::Win32::System::LibraryLoader::{
        DONT_RESOLVE_DLL_REFERENCES, LOAD_LIBRARY_SEARCH_SYSTEM32, LoadLibraryExW,
    };
    use windows::core::PCWSTR;

    let wide: Vec<u16> = format!("{name}\0").encode_utf16().collect();
    match unsafe {
        LoadLibraryExW(
            PCWSTR(wide.as_ptr()),
            None,
            LOAD_LIBRARY_SEARCH_SYSTEM32 | DONT_RESOLVE_DLL_REFERENCES,
        )
    } {
        Ok(h) => {
            let _ = unsafe { FreeLibrary(h) };
            true
        }
        Err(_) => false,
    }
}

#[cfg(windows)]
fn detect_gpus(sources: &mut Vec<String>, unknown_fields: &mut Vec<String>) -> Vec<GpuAdapter> {
    use windows::Win32::Graphics::Dxgi::{
        CreateDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE, IDXGIFactory1,
    };

    let has_cuda_dll = check_system_dll("nvcuda.dll");
    let has_vulkan_dll = check_system_dll("vulkan-1.dll");
    let has_directml_dll = check_system_dll("directml.dll");

    let Ok(factory) = (unsafe { CreateDXGIFactory1::<IDXGIFactory1>() }) else {
        unknown_fields.push("gpus".to_string());
        return Vec::new();
    };
    sources.push("Win32:DXGI:EnumAdapters1".to_string());

    let mut adapters = Vec::new();
    let mut idx = 0u32;
    while let Ok(adapter) = unsafe { factory.EnumAdapters1(idx) } {
        idx += 1;
        let Ok(desc) = (unsafe { adapter.GetDesc1() }) else {
            continue;
        };
        let is_software = (desc.Flags & (DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32)) != 0;
        let name = String::from_utf16_lossy(&desc.Description)
            .trim_matches('\0')
            .trim()
            .to_string();
        if is_software || name.contains("Microsoft Basic Render Driver") {
            continue;
        }
        let dedicated_vram_mb = (desc.DedicatedVideoMemory as u64) / (1024 * 1024);
        let shared_system_mb = (desc.SharedSystemMemory as u64) / (1024 * 1024);

        let vendor = match desc.VendorId {
            0x10DE => "NVIDIA",
            0x1002 => "AMD",
            0x8086 => "Intel",
            0x1414 => "Microsoft",
            0x5143 => "Qualcomm",
            _ => "Other",
        }
        .to_string();

        let adapter_type = if vendor == "NVIDIA" || dedicated_vram_mb >= 2048 {
            GpuAdapterType::Discrete
        } else if dedicated_vram_mb > 0 || shared_system_mb > 0 {
            GpuAdapterType::Integrated
        } else {
            GpuAdapterType::Unknown
        };

        let mut backends = Vec::new();
        if vendor == "NVIDIA" && has_cuda_dll {
            backends.push("cuda".to_string());
        }
        if has_vulkan_dll {
            backends.push("vulkan".to_string());
        }
        if has_directml_dll {
            backends.push("directml".to_string());
        }

        adapters.push(GpuAdapter {
            name,
            vendor,
            adapter_type,
            dedicated_vram_mb,
            shared_system_mb,
            backends,
        });
    }

    adapters
}

#[cfg(not(windows))]
fn detect_gpus(_sources: &mut Vec<String>, unknown_fields: &mut Vec<String>) -> Vec<GpuAdapter> {
    unknown_fields.push("gpus".to_string());
    Vec::new()
}
