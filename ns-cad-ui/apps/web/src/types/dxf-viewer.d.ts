declare module "dxf-viewer" {
    import type { Color } from "three";

    export type ViewerMessageLevel = "info" | "warn" | "error";

    export interface DxfViewerOptions {
        autoResize?: boolean;
        clearColor?: Color;
        clearAlpha?: number;
        canvasWidth?: number;
        canvasHeight?: number;
        antialias?: boolean;
        preserveDrawingBuffer?: boolean;
        pointSize?: number;
    }

    export interface DxfViewerLoadOptions {
        url: string;
        fonts?: string[] | null;
        progressCbk?: (phase: string, processedSize: number, totalSize: number) => void;
        workerFactory?: (() => Worker | null) | null;
    }

    export interface DxfBounds {
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
    }

    export interface DxfPoint {
        x: number;
        y: number;
    }

    export class DxfViewer {
        constructor(container: HTMLElement, options?: DxfViewerOptions | null);
        Load(options: DxfViewerLoadOptions): Promise<void>;
        Destroy(): void;
        Clear(): void;
        Render(): void;
        FitView(minX: number, maxX: number, minY: number, maxY: number, padding?: number): void;
        SetView(center: DxfPoint, width: number): void;
        GetBounds(): DxfBounds | null;
        GetOrigin(): DxfPoint | null;
        Subscribe(eventName: string, handler: (event: CustomEvent) => void): void;
        Unsubscribe(eventName: string, handler: (event: CustomEvent) => void): void;
        HasRenderer(): boolean;
    }
}
