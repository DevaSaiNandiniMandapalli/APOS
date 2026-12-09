import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { ThemeProvider } from "./lib/theme";
import { DevModeProvider } from "./lib/devmode";
import "./styles/index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider>
      <DevModeProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </DevModeProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
