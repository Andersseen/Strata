import { bootstrapApplication } from "@angular/platform-browser";

import { App } from "./app/app";
import { appConfig } from "./app/app.config";
import { recordServerNodes } from "./app/demos/showcase/reuse-probe";
import "./styles.css";

// Before Angular touches the document: the showcase compares against these nodes after hydration.
recordServerNodes(document);
void bootstrapApplication(App, appConfig);
