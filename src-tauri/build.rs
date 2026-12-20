fn main() {
    tauri_build::build();
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    for input in ["../scripts/build-agent-bridge.mjs", "../scripts/cutlane-ai-cli.mjs",
                  "../scripts/agent", "../src", "../package.json"] {
        println!("cargo:rerun-if-changed={input}");
    }
    let bridge = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap()).join("cutlane-ai-cli.mjs");
    let result = std::process::Command::new("node")
        .arg("../scripts/build-agent-bridge.mjs").arg(bridge)
        .status().expect("Building the Cutlane agent bridge requires Node 24");
    assert!(result.success(), "Could not package the Cutlane agent bridge");
    println!("cargo:rerun-if-changed=../native/viewport.h");
    println!("cargo:rerun-if-changed=../native/viewport.cpp");
    println!("cargo:rerun-if-changed=../native/cutout.cpp");
    println!("cargo:rerun-if-changed=../native/onnx/onnxruntime_c_api.h");
    cc::Build::new()
        .cpp(true)
        .std("c++20")
        .flag_if_supported("/EHsc")
        .file("../native/viewport.cpp")
        .file("../native/cutout.cpp")
        .compile("editor_viewport");
    for library in ["d3d11", "dxgi", "d3dcompiler", "user32"] {
        println!("cargo:rustc-link-lib={library}");
    }
}
