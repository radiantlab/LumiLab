/**
 * The entry point: mounts the app and picks the page for the URL.
 */
import "./app/globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Redirect, Route, Switch } from "wouter";
import RootLayout from "./app/layout";
import NotFound from "./app/not-found";
import { Page, preloadPages } from "./app/pages";
import { ROUTES } from "./routes";

const container = document.querySelector("#root");
if (!container) {
  throw new Error("index.html has no #root element");
}

createRoot(container).render(
  <StrictMode>
    <RootLayout>
      <Switch>
        {/* `replace`, so the back button does not bounce off the root. */}
        <Route path="/">
          <Redirect replace to="/pipeline" />
        </Route>
        {ROUTES.map((path) => (
          <Route key={path} path={path}>
            <Page path={path} />
          </Route>
        ))}
        <Route component={NotFound} />
      </Switch>
    </RootLayout>
  </StrictMode>
);

window.addEventListener("load", preloadPages);
