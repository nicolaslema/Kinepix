import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/commissioner";
import "./styles.css";
import { App } from "./App";
import { captureLibraryMessages } from "./model/log";

captureLibraryMessages();
createRoot(document.getElementById("root") as HTMLElement).render(<StrictMode><App /></StrictMode>);
