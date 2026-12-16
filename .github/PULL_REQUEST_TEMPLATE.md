## Summary

- What changed and why:
- Related issue / ticket:

## Architecture & Safety Checklist

- [ ] No new em-dash (`U+2014`) or en-dash (`U+2013`) characters added anywhere
- [ ] Zero hardcoded single-language UI strings in `src/components/**`
- [ ] All desktop IPC mutations go through typed Rust Tauri v2 commands in `src-tauri/src/`
- [ ] No unauthorized external network calls or telemetry added
- [ ] Store packaging preserves `Vellium.Agendamea` identity and disables external auto-updater

## Verification

- [ ] `npm run check:biome` (0 errors, 0 warnings)
- [ ] `npm run lint` (`tsc --noEmit`)
- [ ] `cargo fmt --manifest-path src-tauri/Cargo.toml --check` & `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`
- [ ] `npm test`, `npm run test:ui`, `npm run test:rust`
- [ ] `npm run test:setup` (.NET 10 Release)
- [ ] `npm run build` & `npm run check:budget`
