fn main() {
    tauri_build::build();
    compile_macos_helpers();
}

fn compile_macos_helpers() {
    if std::env::var("CARGO_CFG_TARGET_OS").ok().as_deref() != Some("macos") {
        return;
    }
    let manifest = std::path::PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap());
    let out_dir = std::path::PathBuf::from(std::env::var("OUT_DIR").unwrap());
    let helpers = [
        ("transcribe.swift", "paroom-transcribe"),
        ("segment.swift", "paroom-segment"),
    ];
    for (source, name) in helpers {
        let input = manifest.join("helpers").join(source);
        println!("cargo:rerun-if-changed={}", input.display());
        let output = out_dir.join(name);
        let mut command = std::process::Command::new("swiftc");
        command.args(["-O", "-o"]).arg(&output).arg(&input);
        if name == "paroom-transcribe" {
            let plist = manifest.join("helpers").join("Info.plist");
            println!("cargo:rerun-if-changed={}", plist.display());
            command.args([
                "-Xlinker",
                "-sectcreate",
                "-Xlinker",
                "__TEXT",
                "-Xlinker",
                "__info_plist",
                "-Xlinker",
            ]);
            command.arg(plist);
        }
        let status = command.status();
        match status {
            Ok(code) if code.success() => {
                if name == "paroom-transcribe" {
                    let _ = std::process::Command::new("codesign")
                        .args(["--force", "--sign", "-", "--identifier", "com.paroom.desktop.transcribe"])
                        .arg(&output)
                        .status();
                }
                if let Some(profile_dir) = out_dir.ancestors().nth(3) {
                    let dest = profile_dir.join(name);
                    let _ = std::fs::copy(&output, dest);
                }
                let bin_dir = manifest.join("helpers").join("bin");
                let _ = std::fs::create_dir_all(&bin_dir);
                let _ = std::fs::copy(&output, bin_dir.join(name));
            }
            Ok(_) | Err(_) => {
                println!("cargo:warning=Could not compile {name}. Captions or subject cutout may be unavailable.");
            }
        }
    }
}
