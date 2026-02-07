import {
    type SketchDocument,
    type SketchPrimitive,
    type Vec2,
    type ViewState,
    toCanvasPoint
} from "@ns-cad/sketcher-core";
import type { ControlPointType } from "./sketcherGeometry";

export function drawSketch(
    canvas: HTMLCanvasElement | null,
    view: ViewState,
    document: SketchDocument | null,
    selectedIds: number[],
    hoveredId: number | null,
    highlightIds: number[]
): void {
    if (!canvas) {
        return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        return;
    }

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    if (view.scale > 2) {
        drawGrid(ctx, view, width, height);
    }

    drawAxes(ctx, view, width, height);

    const selectedIdSet = new Set(selectedIds);

    if (document && document.primitives.length > 0) {
        document.primitives.forEach(primitive => {
            const isHighlighted = highlightIds.includes(primitive.id);
            drawPrimitive(ctx, view, primitive, isHighlighted);
        });
    }

    if (document && selectedIds.length > 0) {
        selectedIds.forEach(selectedId => {
            const selected = document.primitives.find(p => p.id === selectedId);
            if (selected) {
                drawOutlinedPrimitive(ctx, view, selected, "#f00");
            }
        });

        const primarySelectedId = selectedIds[0];
        const primarySelected = document.primitives.find(p => p.id === primarySelectedId);
        if (primarySelected) {
            drawControlPointsForPrimitive(ctx, view, primarySelected);
        }
    }

    if (document && hoveredId != null && !selectedIdSet.has(hoveredId)) {
        const hovered = document.primitives.find(p => p.id === hoveredId);
        if (hovered) {
            drawOutlinedPrimitive(ctx, view, hovered, "#ff9900");
        }
    }
}

function drawGrid(ctx: CanvasRenderingContext2D, view: ViewState, width: number, height: number): void {
    const gridSize = 10;
    const gridStep = gridSize * view.scale;

    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 0.5;

    for (let x = view.offsetX % gridStep; x < width; x += gridStep) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }

    for (let y = view.offsetY % gridStep; y < height; y += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }
}

function drawAxes(ctx: CanvasRenderingContext2D, view: ViewState, width: number, height: number): void {
    ctx.strokeStyle = "#999";
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(0, view.offsetY);
    ctx.lineTo(width, view.offsetY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(view.offsetX, 0);
    ctx.lineTo(view.offsetX, height);
    ctx.stroke();
}

function drawPrimitive(
    ctx: CanvasRenderingContext2D,
    view: ViewState,
    primitive: SketchPrimitive,
    isHighlighted: boolean
): void {
    if (primitive.isConstruction) {
        ctx.strokeStyle = "#999";
        ctx.setLineDash([5, 5]);
    } else if (isHighlighted) {
        ctx.strokeStyle = "#ff9900";
        ctx.lineWidth = 2;
        ctx.setLineDash([]);
    } else {
        ctx.strokeStyle = "#000";
        ctx.setLineDash([]);
    }

    ctx.lineWidth = isHighlighted ? 2 : 1;

    switch (primitive.type) {
        case "CIRCLE":
            drawCircle(ctx, view, primitive.params);
            break;
        case "LINE":
            drawLine(ctx, view, primitive.params);
            break;
        case "ARC":
            drawArc(ctx, view, primitive.params);
            break;
        case "POINT":
            drawPoint(ctx, view, primitive.params);
            break;
        default:
            break;
    }

    ctx.setLineDash([]);
}

function drawOutlinedPrimitive(
    ctx: CanvasRenderingContext2D,
    view: ViewState,
    primitive: SketchPrimitive,
    strokeStyle: string
): void {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);

    switch (primitive.type) {
        case "CIRCLE":
            drawCircle(ctx, view, primitive.params);
            break;
        case "LINE":
            drawLine(ctx, view, primitive.params);
            break;
        case "ARC":
            drawArc(ctx, view, primitive.params);
            break;
        case "POINT":
            drawPoint(ctx, view, primitive.params);
            break;
        default:
            break;
    }

    ctx.restore();
}

function drawPoint(ctx: CanvasRenderingContext2D, view: ViewState, params: number[]): void {
    const [x, y] = params;
    const canvasPoint = toCanvasPoint(view, { x, y });

    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(canvasPoint.x, canvasPoint.y, 3, 0, 2 * Math.PI);
    ctx.fill();
}

function drawCircle(ctx: CanvasRenderingContext2D, view: ViewState, params: number[]): void {
    const [cx, cy, r] = params;
    const center = toCanvasPoint(view, { x: cx, y: cy });
    const radius = r * view.scale;

    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = "#f00";
    ctx.beginPath();
    ctx.arc(center.x, center.y, 3, 0, 2 * Math.PI);
    ctx.fill();
}

function drawLine(ctx: CanvasRenderingContext2D, view: ViewState, params: number[]): void {
    const [x1, y1, x2, y2] = params;
    const p1 = toCanvasPoint(view, { x: x1, y: y1 });
    const p2 = toCanvasPoint(view, { x: x2, y: y2 });

    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
}

function drawArc(ctx: CanvasRenderingContext2D, view: ViewState, params: number[]): void {
    const [cx, cy, r, startAngle, endAngle] = params;
    const center = toCanvasPoint(view, { x: cx, y: cy });
    const radius = r * view.scale;

    const canvasStartAngle = -startAngle;
    const canvasEndAngle = -endAngle;

    ctx.beginPath();
    if (canvasStartAngle < canvasEndAngle) {
        ctx.arc(center.x, center.y, radius, canvasStartAngle, canvasEndAngle, false);
    } else {
        ctx.arc(center.x, center.y, radius, canvasStartAngle, canvasEndAngle, true);
    }
    ctx.stroke();

    const startX = center.x + radius * Math.cos(canvasStartAngle);
    const startY = center.y + radius * Math.sin(canvasStartAngle);
    const endX = center.x + radius * Math.cos(canvasEndAngle);
    const endY = center.y + radius * Math.sin(canvasEndAngle);

    ctx.fillStyle = "#00f";
    ctx.beginPath();
    ctx.arc(startX, startY, 2, 0, 2 * Math.PI);
    ctx.fill();

    ctx.fillStyle = "#f00";
    ctx.beginPath();
    ctx.arc(endX, endY, 2, 0, 2 * Math.PI);
    ctx.fill();
}

function drawControlPoint(ctx: CanvasRenderingContext2D, view: ViewState, point: Vec2, type: ControlPointType): void {
    const canvasPoint = toCanvasPoint(view, point);

    let color;
    switch (type) {
        case "center":
            color = "#3498db";
            break;
        case "radius":
            color = "#2ecc71";
            break;
        case "start":
            color = "#e74c3c";
            break;
        case "end":
            color = "#9b59b6";
            break;
        case "mid":
            color = "#ff9900";
            break;
        case "point":
            color = "#3498db";
            break;
        default:
            color = "#ff9900";
    }

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(canvasPoint.x, canvasPoint.y, 6, 0, 2 * Math.PI);
    ctx.fill();

    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(canvasPoint.x, canvasPoint.y, 6, 0, 2 * Math.PI);
    ctx.stroke();
}

function drawControlPointsForPrimitive(
    ctx: CanvasRenderingContext2D,
    view: ViewState,
    primitive: SketchPrimitive
): void {
    const nums = primitive.params;

    switch (primitive.type) {
        case "CIRCLE": {
            const [cx, cy, r] = nums;
            drawControlPoint(ctx, view, { x: cx, y: cy }, "center");
            drawControlPoint(ctx, view, { x: cx + r, y: cy }, "radius");
            break;
        }
        case "LINE": {
            const [x1, y1, x2, y2] = nums;
            drawControlPoint(ctx, view, { x: x1, y: y1 }, "start");
            drawControlPoint(ctx, view, { x: x2, y: y2 }, "end");
            break;
        }
        case "ARC": {
            const [cx, cy, r, startAngle, endAngle] = nums;
            drawControlPoint(ctx, view, { x: cx, y: cy }, "center");
            const radiusPointX = cx + r * Math.cos(startAngle + Math.PI / 2);
            const radiusPointY = cy + r * Math.sin(startAngle + Math.PI / 2);
            drawControlPoint(ctx, view, { x: radiusPointX, y: radiusPointY }, "radius");
            const startPointX = cx + r * Math.cos(startAngle);
            const startPointY = cy + r * Math.sin(startAngle);
            drawControlPoint(ctx, view, { x: startPointX, y: startPointY }, "start");
            const endPointX = cx + r * Math.cos(endAngle);
            const endPointY = cy + r * Math.sin(endAngle);
            drawControlPoint(ctx, view, { x: endPointX, y: endPointY }, "end");
            const midAngle = (startAngle + endAngle) / 2;
            const midPointX = cx + r * Math.cos(midAngle);
            const midPointY = cy + r * Math.sin(midAngle);
            drawControlPoint(ctx, view, { x: midPointX, y: midPointY }, "mid");
            break;
        }
        case "POINT": {
            const [px, py] = nums;
            drawControlPoint(ctx, view, { x: px, y: py }, "point");
            break;
        }
        default:
            break;
    }
}
