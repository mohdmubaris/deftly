declare module "imagetracerjs" {
  interface TraceImageData {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  }
  const ImageTracer: {
    imagedataToSVG(imgd: TraceImageData, options?: Record<string, number | boolean | string> | string): string;
  };
  export default ImageTracer;
}
