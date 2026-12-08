import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import { connect } from "./lib/data.ts";
import { route } from "./lib/routes.ts";
import { applyTheme } from "./lib/theme.ts";

applyTheme();
const target = route(window.location.pathname);
connect("portal" in target && target.portal === "admin" ? "employee" : "customer");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
