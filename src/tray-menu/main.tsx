import React from "react";
import ReactDOM from "react-dom/client";
import { TrayMenuApp } from "./TrayMenuApp";
import "./tray-menu.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <TrayMenuApp />
  </React.StrictMode>,
);
