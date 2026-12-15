const COMMANDS: &[&str] = &[
    "get_permissions",
    "request_permission",
    "set_system_bars_theme",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .ios_path("ios")
        .build();
}
