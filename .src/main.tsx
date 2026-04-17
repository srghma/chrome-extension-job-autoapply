import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import cssText from "./index.css?inline";
import { initAutomationListener } from "./automation";

// Initialize the DOM automation listener for background commands
initAutomationListener();

const root = document.createElement("div");
root.id = "djinni-helper-root";
document.body.appendChild(root);

const shadow = root.attachShadow({ mode: "open" });
const shadowRoot = document.createElement("div");
shadowRoot.id = "shadow-wrapper";
shadow.appendChild(shadowRoot);

const styleSheet = new CSSStyleSheet();
styleSheet.replaceSync(cssText);
shadow.adoptedStyleSheets = [styleSheet];

ReactDOM.createRoot(shadowRoot).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
