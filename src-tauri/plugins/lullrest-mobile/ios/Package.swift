// swift-tools-version:5.5
import PackageDescription

let package = Package(
  name: "tauri-plugin-lullrest-mobile",
  platforms: [
    .iOS(.v16),
  ],
  products: [
    .library(
      name: "tauri-plugin-lullrest-mobile",
      type: .static,
      targets: ["tauri-plugin-lullrest-mobile"]
    )
  ],
  dependencies: [
    .package(name: "Tauri", path: "../.tauri/tauri-api")
  ],
  targets: [
    .target(
      name: "tauri-plugin-lullrest-mobile",
      dependencies: [
        .byName(name: "Tauri")
      ],
      path: "Sources"
    )
  ]
)
