import PipelinePage from "./page";
import { SelectedImageProvider } from "./selected-image-context";

export default function PipelineRoute() {
  return (
    <SelectedImageProvider>
      <PipelinePage />
    </SelectedImageProvider>
  );
}
