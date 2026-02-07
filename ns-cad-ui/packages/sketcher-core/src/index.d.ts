export type Vec2 = {
    x: number;
    y: number;
};
export type SketchPrimitiveType = "POINT" | "LINE" | "CIRCLE" | "ARC";
export type SketchPrimitive = {
    id: number;
    type: SketchPrimitiveType;
    isConstruction: boolean;
    params: number[];
};
export type SketchDocument = {
    id: string;
    primitives: SketchPrimitive[];
};
export type ViewState = {
    offsetX: number;
    offsetY: number;
    scale: number;
    canvasWidth: number;
    canvasHeight: number;
};
export type SketcherState = {
    document: SketchDocument | null;
    view: ViewState;
    selectedPrimitiveId: number | null;
};
export declare function createEmptyDocument(id: string): SketchDocument;
export declare function createInitialViewState(): ViewState;
export declare function createInitialSketcherState(): SketcherState;
export declare function setCanvasSize(view: ViewState, width: number, height: number): ViewState;
export declare function centerViewOnOrigin(view: ViewState): ViewState;
export declare function toCanvasPoint(view: ViewState, point: Vec2): Vec2;
export declare function toCadPoint(view: ViewState, point: Vec2): Vec2;
export declare function fitViewToDocument(view: ViewState, document: SketchDocument | null, margin?: number): ViewState;
