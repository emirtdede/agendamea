using System.IO;
using System.IO.Compression;
using System.Text;
using Agendamea.Setup.Engine;
using Agendamea.Setup.Localization;

var failures = new List<string>();
void Check(bool condition, string name)
{
    if (condition)
    {
        Console.WriteLine($"[PASS] {name}");
    }
    else
    {
        Console.WriteLine($"[FAIL] {name}");
        failures.Add(name);
    }
}

// 1. All 73 world languages embedded + 4 RTL languages + zero em/en-dash + zero AI reference
var allLocales = LocaleManager.All;
Check(allLocales.Count == 73, $"73 world languages embedded (actual: {allLocales.Count})");
var tr = LocaleManager.Resolve("tr");
var en = LocaleManager.Resolve("en");
var ar = LocaleManager.Resolve("ar");
var fa = LocaleManager.Resolve("fa");
var he = LocaleManager.Resolve("he");
var ur = LocaleManager.Resolve("ur");
var swLocale = LocaleManager.Resolve("sw");
var kyLocale = LocaleManager.Resolve("ky");
Check(swLocale.Code == "sw" && !swLocale.IsRtl, "Swahili (Africa) locale resolves cleanly");
Check(kyLocale.Code == "ky" && !kyLocale.IsRtl, "Kyrgyz locale resolves cleanly");
Check(tr.Code == "tr" && !tr.IsRtl && tr.InstallButton == "Kur", "Turkish locale resolves cleanly");
Check(tr.ToString() == tr.DisplayLabel && tr.ToString() == "Türkçe (TR)", "InstallerLocale.ToString() returns DisplayLabel");
Check(en.Code == "en" && !en.IsRtl && en.InstallButton == "Install", "English locale resolves cleanly");
Check(ar.Code == "ar" && ar.IsRtl && fa.IsRtl && he.IsRtl && ur.IsRtl, "All 4 RTL locales (ar, fa, he, ur) mark IsRtl = true");
Check(!System.Text.RegularExpressions.Regex.IsMatch(en.Tagline, @"\bAI\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase), "English tagline removes removed AI claims");
Check(!allLocales.Any(l => l.Code != "en" && l.FooterText == en.FooterText), "Zero English footerText fallback across all 72 non-English installer locales");
Check(!string.IsNullOrWhiteSpace(tr.OptionsTipText) && !string.IsNullOrWhiteSpace(tr.CopyDetailsButton),
    "OptionsTipText and CopyDetailsButton are populated");

var dashLeak = allLocales.Any(l =>
    new[]
    {
        l.WindowTitle, l.UninstallWindowTitle, l.Tagline, l.InstallButton, l.OptionsButton,
        l.OptionsTitle, l.OptionsTipText, l.DoneTitle, l.DoneSubtitle, l.UninstallTitle,
        l.UninstallSubtitle, l.UninstalledTitle, l.UninstalledSubtitle, l.FooterText, l.CopyDetailsButton,
    }.Any(s => s.Contains('\u2013') || s.Contains('\u2014')));
Check(!dashLeak, "Zero em/en-dash leakage across all 73 installer locales");

// 2. CLI Options Parsing (NSIS / Inno / Silent / Custom Dir / Uninstall flags)
string[] cli1Args = ["/S", "/DIR=C:\\Temp\\AgendameaTest", "--lang=en", "--no-desktop", "--startup"];
var cli1 = CliOptions.Parse(cli1Args);
Check(cli1.Silent && !cli1.Uninstall && cli1.InstallDir.EndsWith("AgendameaTest") && cli1.LanguageCode == "en" && !cli1.CreateDesktopShortcut && cli1.LaunchAtStartup,
    "CLI parser handles /S, /DIR=..., --lang, --no-desktop, --startup");

string[] cli2Args = ["/VERYSILENT", "--delete-data"];
var cli2 = CliOptions.Parse(cli2Args, @"C:\Temp\MyInstall\uninstall.exe");
Check(cli2.Silent && cli2.Uninstall && cli2.DeleteUserData && cli2.InstallDir.EndsWith("MyInstall"),
    "CLI parser auto-detects uninstall.exe mode and --delete-data");

// 3. Appended-ZIP SFX Build -> Trailer Read -> Safe Extract -> Clean Stub Copy -> Headless Install & Uninstall E2E
var tmpRoot = Path.Combine(Path.GetTempPath(), $"agendamea-setup-test-{Guid.NewGuid():N}");
Directory.CreateDirectory(tmpRoot);
try
{
    var fakeStub = Path.Combine(tmpRoot, "stub.exe");
    var fakeStubBytes = Encoding.UTF8.GetBytes("MZ_FAKE_STUB_BINARY_HEADER_" + new string('X', 4096));
    File.WriteAllBytes(fakeStub, fakeStubBytes);

    var payloadSrcDir = Path.Combine(tmpRoot, "payload-src");
    Directory.CreateDirectory(Path.Combine(payloadSrcDir, "resources"));
    File.WriteAllText(Path.Combine(payloadSrcDir, "VelliumTasks.exe"), "FAKE_TAURI_APP");
    File.WriteAllText(Path.Combine(payloadSrcDir, "resources", "app-update.yml"), "provider: github\n");

    var payloadZip = Path.Combine(tmpRoot, "payload.zip");
    ZipFile.CreateFromDirectory(payloadSrcDir, payloadZip);

    var sfxExe = Path.Combine(tmpRoot, "Agendamea-Setup-Test.exe");
    SfxPayloadReader.BuildBundle(fakeStub, payloadZip, sfxExe);

    var trailer = SfxPayloadReader.TryReadTrailer(sfxExe);
    Check(trailer is not null && trailer.Value.PayloadOffset == fakeStubBytes.Length,
        "SFX trailer offset matches exact stub length");

    var installDir = Path.Combine(tmpRoot, "installed");
    var engine = new InstallEngine();
    var installOpts = new CliOptions
    {
        Silent = true,
        InstallDir = installDir,
        SkipWindowsIntegration = true,
    };
    await engine.InstallAsync(installOpts, tr, sfxExe, progress: null);

    var installedAppExe = Path.Combine(installDir, "VelliumTasks.exe");
    var installedUninstallExe = Path.Combine(installDir, "uninstall.exe");
    Check(File.Exists(installedAppExe), "InstallEngine extracted VelliumTasks.exe from SFX payload");
    Check(File.Exists(installedUninstallExe), "InstallEngine wrote clean uninstall.exe stub");
    Check(new FileInfo(installedUninstallExe).Length == fakeStubBytes.Length,
        "uninstall.exe strips embedded ZIP payload (exact stub size)");

    // Zip-Slip path traversal defense test
    var badZip = Path.Combine(tmpRoot, "zipslip.zip");
    using (var z = ZipFile.Open(badZip, ZipArchiveMode.Create))
    {
        var entry = z.CreateEntry("../evil.txt");
        using var sw = new StreamWriter(entry.Open());
        sw.Write("malicious");
    }
    var zipSlipRejected = false;
    try
    {
        SfxPayloadReader.ExtractPayload(sfxExe, Path.Combine(tmpRoot, "zipslip-out"), badZip, null, CancellationToken.None);
    }
    catch (InvalidOperationException)
    {
        zipSlipRejected = true;
    }
    Check(zipSlipRejected, "SfxPayloadReader rejects Zip-Slip path traversal entries");

    // Verify Windows shortcut writes System.AppUserModel.ID for native Toast Notifications
    var testLnkPath = Path.Combine(tmpRoot, "VelliumTasks-AumidTest.lnk");
    ShellIntegration.CreateShortcut(testLnkPath, installedAppExe, installDir, "Vellium Tasks");
    var readAumid = ShellIntegration.ReadShortcutAppUserModelId(testLnkPath);
    Check(readAumid == ShellIntegration.AppUserModelId,
        $"Shortcut embeds System.AppUserModel.ID ({ShellIntegration.AppUserModelId})");

    // Headless uninstall cleans up installed directory cleanly
    var uninstallOpts = new CliOptions
    {
        Silent = true,
        Uninstall = true,
        DeleteUserData = false,
        InstallDir = installDir,
        SkipWindowsIntegration = true,
    };
    await engine.UninstallAsync(uninstallOpts, tr, sfxExe, progress: null);
    Check(!File.Exists(installedAppExe) && !Directory.Exists(installDir),
        "UninstallEngine cleanly removes installed app files and directory");

    // 4. Parallel Brotli AGM_SFX2 Build -> Trailer -> Parallel Extract -> Clean Uninstaller -> Path Traversal Defense
    var sfxV2Exe = Path.Combine(tmpRoot, "Agendamea-Setup-V2-Test.exe");
    SfxPayloadReader.BuildV2Bundle(fakeStub, payloadSrcDir, sfxV2Exe);
    var trailerV2 = SfxPayloadReader.TryReadTrailer(sfxV2Exe);
    Check(trailerV2 is not null && trailerV2.Value.FormatVersion == 2 && trailerV2.Value.PayloadOffset == fakeStubBytes.Length,
        "AGM_SFX2 trailer reads version 2 and exact stub offset");

    var installV2Dir = Path.Combine(tmpRoot, "installed-v2");
    await engine.InstallAsync(new CliOptions { Silent = true, InstallDir = installV2Dir, SkipWindowsIntegration = true }, tr, sfxV2Exe, progress: null);
    Check(
        File.Exists(Path.Combine(installV2Dir, "VelliumTasks.exe")) &&
        File.ReadAllText(Path.Combine(installV2Dir, "VelliumTasks.exe")) == "FAKE_TAURI_APP" &&
        File.Exists(Path.Combine(installV2Dir, "resources", "app-update.yml")) &&
        new FileInfo(Path.Combine(installV2Dir, "uninstall.exe")).Length == fakeStubBytes.Length,
        "AGM_SFX2 parallel Brotli extraction preserves file bytes and strips payload from uninstall.exe");

    var badV2Exe = Path.Combine(tmpRoot, "bad-v2.exe");
    SfxPayloadReader.BuildV2Bundle(fakeStub, payloadSrcDir, badV2Exe, customEntries: [("../evil-v2.txt", Encoding.UTF8.GetBytes("bad"))]);
    var v2ZipSlipRejected = false;
    try
    {
        SfxPayloadReader.ExtractPayload(badV2Exe, Path.Combine(tmpRoot, "bad-v2-out"), null, null, CancellationToken.None);
    }
    catch (InvalidOperationException)
    {
        v2ZipSlipRejected = true;
    }
    Check(v2ZipSlipRejected, "AGM_SFX2 rejects Zip-Slip path traversal entries");
}
finally
{
    try { Directory.Delete(tmpRoot, recursive: true); } catch { }
}

if (failures.Count > 0)
{
    Console.Error.WriteLine($"FAILED {failures.Count} check(s).");
    Environment.Exit(1);
}
Console.WriteLine("ALL SETUP TESTS PASSED!");
