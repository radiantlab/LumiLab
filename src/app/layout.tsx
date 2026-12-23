/**
 * Root layout component for the LumiLab application.
 *
 * This component serves as the main wrapper for all pages in the application.
 * It includes the providers, the initialization component, and the navigation bar
 * that appears on all pages. The document around it is `index.html`.
 */
import { NuqsAdapter } from "nuqs/adapters/react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import Initialization from "./init";
import Navigation from "./navigation";
import { PipelineStatusProvider } from "./pipeline-status-context";
import { ThemeProvider } from "./theme-provider";

/**
 * Root layout component that wraps all pages in the application.
 *
 * @param children - The child components/pages to be rendered within the layout
 * @returns The navigation bar with the page under it
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ThemeProvider>
      {/*
            TooltipProvider wraps the navigation as well as the pages. It used
            to sit inside, which meant a tooltip anywhere in the header threw
            "Tooltip must be used within TooltipProvider".
          */}
      <TooltipProvider>
        {/* Initialize the application settings */}
        <Initialization />
        {/* Render the navigation bar */}
        <Navigation />
        <Toaster position="bottom-left" />
        <NuqsAdapter>
          <PipelineStatusProvider>
            {/*
                  Every page gets a bounded box rather than being left to size
                  itself against the viewport. The body is `h-screen
                  overflow-hidden` so the generator page can drive its own
                  resizable panels, which meant any other page taller than the
                  screen was silently clipped instead of scrolling. `min-h-0`
                  is the part that matters: without it a flex child refuses to
                  shrink below its content and hands nothing to overflow.
                */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {children}
            </div>
          </PipelineStatusProvider>
        </NuqsAdapter>
      </TooltipProvider>
    </ThemeProvider>
  );
}
