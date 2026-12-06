import { render } from "preact";
import { App } from "./App";
import "./styles.css";

const el = document.getElementById("app");
if (!el) throw new Error("#app missing");
render(<App />, el);
