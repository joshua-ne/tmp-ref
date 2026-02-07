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

export function createEmptyDocument(id: string): SketchDocument {
    return {
        id,
        primitives: []
    };
}

export function createInitialViewState(): ViewState {
    return {
        offsetX: 0,
        offsetY: 0,
        scale: 5,
        canvasWidth: 0,
        canvasHeight: 0
    };
}

export function createInitialSketcherState(): SketcherState {
    return {
        document: null,
        view: createInitialViewState(),
        selectedPrimitiveId: null
    };
}

export function setCanvasSize(view: ViewState, width: number, height: number): ViewState {
    return {
        ...view,
        canvasWidth: width,
        canvasHeight: height
    };
}

export function centerViewOnOrigin(view: ViewState): ViewState {
    if (view.canvasWidth <= 0 || view.canvasHeight <= 0) {
        return view;
    }

    return {
        ...view,
        offsetX: view.canvasWidth / 2,
        offsetY: view.canvasHeight / 2
    };
}

export function toCanvasPoint(view: ViewState, point: Vec2): Vec2 {
    return {
        x: point.x * view.scale + view.offsetX,
        y: -point.y * view.scale + view.offsetY
    };
}

export function toCadPoint(view: ViewState, point: Vec2): Vec2 {
    return {
        x: (point.x - view.offsetX) / view.scale,
        y: -(point.y - view.offsetY) / view.scale
    };
}

export function fitViewToDocument(view: ViewState, document: SketchDocument | null, margin = 20): ViewState {
    if (!document || !document.primitives.length || view.canvasWidth <= 0 || view.canvasHeight <= 0) {
        return view;
    }

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    document.primitives.forEach(primitive => {
        const { type, params } = primitive;

        switch (type) {
            case "CIRCLE": {
                const [cx, cy, r] = params;
                minX = Math.min(minX, cx - r);
                minY = Math.min(minY, cy - r);
                maxX = Math.max(maxX, cx + r);
                maxY = Math.max(maxY, cy + r);
                break;
            }
            case "LINE": {
                const [x1, y1, x2, y2] = params;
                minX = Math.min(minX, x1, x2);
                minY = Math.min(minY, y1, y2);
                maxX = Math.max(maxX, x1, x2);
                maxY = Math.max(maxY, y1, y2);
                break;
            }
            case "ARC": {
                const [cx, cy, r] = params;
                minX = Math.min(minX, cx - r);
                minY = Math.min(minY, cy - r);
                maxX = Math.max(maxX, cx + r);
                maxY = Math.max(maxY, cy + r);
                break;
            }
            case "POINT": {
                const [px, py] = params;
                minX = Math.min(minX, px);
                minY = Math.min(minY, py);
                maxX = Math.max(maxX, px);
                maxY = Math.max(maxY, py);
                break;
            }
        }
    });

    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
        return view;
    }

    minX -= margin;
    minY -= margin;
    maxX += margin;
    maxY += margin;

    const width = maxX - minX;
    const height = maxY - minY;

    if (width <= 0 || height <= 0) {
        return view;
    }

    const scaleX = view.canvasWidth / width;
    const scaleY = view.canvasHeight / height;
    let scale = Math.min(scaleX, scaleY);
    scale = Math.max(0.1, Math.min(scale, 50));

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    return {
        ...view,
        scale,
        offsetX: view.canvasWidth / 2 - centerX * scale,
        offsetY: view.canvasHeight / 2 + centerY * scale
    };
}

