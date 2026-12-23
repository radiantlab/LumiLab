"use client";

import { ArrowDownOnSquareStackIcon } from "@heroicons/react/24/solid";
import path from "path";
import { useCallback } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import type { DropzoneChildrenProps } from "@/components/ui/tauri-dropzone";
import { TauriDropzone } from "@/components/ui/tauri-dropzone";
import { pickFiles } from "@/lib/host/pick";
import { pickOrReport } from "@/lib/report-unreadable";
import { cn } from "@/lib/utils";
import { serializeViewerUrl } from "./viewer-url";

export default function ImageViewer() {
  const [, navigate] = useLocation();
  const attemptView = (filePath: string) => {
    if (path.extname(filePath).toLowerCase() !== ".hdr") {
      toast.error("The selected file is not an HDR image");
      return;
    }
    navigate(serializeViewerUrl("/viewer/view", { filePath }));
  };

  return (
    <TauriDropzone
      className="size-full p-16"
      id="image-viewer-input"
      onClick={async () => {
        const [selectedFile] = await pickOrReport(
          pickFiles({
            filters: [{ extensions: ["hdr"], name: "HDR Image" }],
            multiple: false,
          })
        );
        if (selectedFile) {
          attemptView(selectedFile);
        }
      }}
      onDrop={(paths) => {
        const [firstPath] = paths;
        if (paths.length !== 1 || !firstPath) {
          toast.error("Only one image can be viewed at a time");
          return;
        }
        attemptView(firstPath);
      }}
    >
      {useCallback(
        ({ isDragActive }: DropzoneChildrenProps) => (
          <div
            className={cn(
              "grid size-full cursor-pointer place-items-center border-8 border-dashed p-4 text-border transition-colors focus:outline-hidden",
              "hover:border-foreground hover:text-foreground",
              // show invalid via group parent from Field as red
              "group-data-[invalid=true]/field:text-destructive",
              { "border-foreground text-foreground": isDragActive }
            )}
          >
            <div className="grid place-items-center gap-2">
              <ArrowDownOnSquareStackIcon className="size-16" />
              <p>Drop or select an .hdr image here</p>
            </div>
          </div>
        ),
        []
      )}
    </TauriDropzone>
  );
}
