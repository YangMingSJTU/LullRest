import React from "react";
import ReactDOM from "react-dom/client";
import { TrayMenuApp } from "./TrayMenuApp";
import "./tray-menu.css";

if (navigator.userAgent.toLowerCase().includes("mac")) {
  document.documentElement.classList.add("platform-macos");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <TrayMenuApp />
  </React.StrictMode>,
);
