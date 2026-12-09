import { ImageStudioTool } from "./ImageStudioTool";

export function ImageConvertTool() {
  return <ImageStudioTool operation="convert" />;
}

export function ImageCompressTool() {
  return <ImageStudioTool operation="compress" />;
}

export function ImageResizeTool() {
  return <ImageStudioTool operation="resize" />;
}
