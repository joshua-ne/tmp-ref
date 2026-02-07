import {
    type SketchDocument,
    type SketchPrimitive,
    type SketchPrimitiveType,
    type Vec2,
    type ViewState,
    toCadPoint
} from "@ns-cad/sketcher-core";

export type ControlPointType = "center" | "radius" | "start" | "end" | "mid" | "point";

export type ActiveControlPoint = {
    primitiveId: number;
    type: ControlPointType;
    index: number;
};

export type BoundingBox = {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
};

function normalizeAngle(angle: number): number {
    const twoPi = 2 * Math.PI;
    const normalized = angle % twoPi;
    return normalized < 0 ? normalized + twoPi : normalized;
}

function isAngleInSweep(angle: number, startAngle: number, endAngle: number): boolean {
    const target = normalizeAngle(angle);
    const start = normalizeAngle(startAngle);
    const end = normalizeAngle(endAngle);

    if (start <= end) {
        return target >= start && target <= end;
    }
    return target >= start || target <= end;
}

export function createPrimitiveAt(
    type: SketchPrimitiveType,
    view: ViewState,
    canvasPoint: Vec2,
    currentDocument: SketchDocument | null
): SketchPrimitive {
    const cadPoint = toCadPoint(view, canvasPoint);
    const existing = currentDocument?.primitives ?? [];
    const nextId = existing.length > 0 ? Math.max(...existing.map(p => p.id)) + 1 : 1;

    let params: number[] = [];

    switch (type) {
        case "POINT":
            params = [cadPoint.x, cadPoint.y];
            break;
        case "LINE":
            params = [cadPoint.x, cadPoint.y, cadPoint.x + 50, cadPoint.y];
            break;
        case "CIRCLE":
            params = [cadPoint.x, cadPoint.y, 25];
            break;
        case "ARC":
            params = [cadPoint.x, cadPoint.y, 25, 0, Math.PI];
            break;
    }

    return {
        id: nextId,
        type,
        params,
        isConstruction: false
    };
}

export function isPointOnPrimitive(view: ViewState, primitive: SketchPrimitive, canvasPoint: Vec2): boolean {
    const cadPoint = toCadPoint(view, canvasPoint);
    const tolerance = Math.max(5 / view.scale, 0.1);

    switch (primitive.type) {
        case "CIRCLE": {
            const [cx, cy, r] = primitive.params;
            const distance = Math.sqrt((cadPoint.x - cx) ** 2 + (cadPoint.y - cy) ** 2);
            return Math.abs(distance - r) < tolerance;
        }
        case "LINE": {
            const [x1, y1, x2, y2] = primitive.params;
            const A = y2 - y1;
            const B = x1 - x2;
            const C = x2 * y1 - x1 * y2;
            const distanceToLine = Math.abs(A * cadPoint.x + B * cadPoint.y + C) / Math.sqrt(A * A + B * B);
            const dot1 = (cadPoint.x - x1) * (x2 - x1) + (cadPoint.y - y1) * (y2 - y1);
            const dot2 = (cadPoint.x - x2) * (x1 - x2) + (cadPoint.y - y2) * (y1 - y2);
            return distanceToLine < tolerance && dot1 >= 0 && dot2 >= 0;
        }
        case "ARC": {
            const [cx, cy, r, start, end] = primitive.params;
            const distance = Math.sqrt((cadPoint.x - cx) ** 2 + (cadPoint.y - cy) ** 2);
            if (Math.abs(distance - r) < tolerance) {
                let angle = Math.atan2(cadPoint.y - cy, cadPoint.x - cx);
                if (angle < 0) {
                    angle += 2 * Math.PI;
                }
                let normalizedStart = start < 0 ? start + 2 * Math.PI : start;
                let normalizedEnd = end < 0 ? end + 2 * Math.PI : end;
                if (normalizedEnd < normalizedStart) {
                    return angle >= normalizedStart || angle <= normalizedEnd;
                }
                return angle >= normalizedStart && angle <= normalizedEnd;
            }
            return false;
        }
        case "POINT": {
            const [px, py] = primitive.params;
            return Math.abs(cadPoint.x - px) < tolerance && Math.abs(cadPoint.y - py) < tolerance;
        }
        default:
            return false;
    }
}

export function findPrimitiveAtPoint(
    document: SketchDocument | null,
    view: ViewState,
    canvasPoint: Vec2
): SketchPrimitive | null {
    if (!document || !document.primitives.length) {
        return null;
    }
    for (let i = document.primitives.length - 1; i >= 0; i -= 1) {
        const primitive = document.primitives[i];
        if (isPointOnPrimitive(view, primitive, canvasPoint)) {
            return primitive;
        }
    }
    return null;
}

export function hitControlPoint(
    view: ViewState,
    primitive: SketchPrimitive,
    canvasPoint: Vec2
): ActiveControlPoint | null {
    const cadPoint = toCadPoint(view, canvasPoint);
    const tolerance = 8 / view.scale;
    const nums = primitive.params;

    switch (primitive.type) {
        case "CIRCLE": {
            const [cx, cy, r] = nums;
            if (Math.abs(cadPoint.x - cx) < tolerance && Math.abs(cadPoint.y - cy) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "center",
                    index: 0
                };
            }
            if (Math.abs(cadPoint.x - (cx + r)) < tolerance && Math.abs(cadPoint.y - cy) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "radius",
                    index: 1
                };
            }
            break;
        }
        case "LINE": {
            const [x1, y1, x2, y2] = nums;
            if (Math.abs(cadPoint.x - x1) < tolerance && Math.abs(cadPoint.y - y1) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "start",
                    index: 0
                };
            }
            if (Math.abs(cadPoint.x - x2) < tolerance && Math.abs(cadPoint.y - y2) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "end",
                    index: 2
                };
            }
            break;
        }
        case "ARC": {
            const [cx, cy, r, startAngle, endAngle] = nums;
            if (Math.abs(cadPoint.x - cx) < tolerance && Math.abs(cadPoint.y - cy) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "center",
                    index: 0
                };
            }
            const radiusPointX = cx + r * Math.cos(startAngle + Math.PI / 2);
            const radiusPointY = cy + r * Math.sin(startAngle + Math.PI / 2);
            if (Math.abs(cadPoint.x - radiusPointX) < tolerance && Math.abs(cadPoint.y - radiusPointY) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "radius",
                    index: 1
                };
            }
            const startPointX = cx + r * Math.cos(startAngle);
            const startPointY = cy + r * Math.sin(startAngle);
            if (Math.abs(cadPoint.x - startPointX) < tolerance && Math.abs(cadPoint.y - startPointY) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "start",
                    index: 3
                };
            }
            const endPointX = cx + r * Math.cos(endAngle);
            const endPointY = cy + r * Math.sin(endAngle);
            if (Math.abs(cadPoint.x - endPointX) < tolerance && Math.abs(cadPoint.y - endPointY) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "end",
                    index: 4
                };
            }
            const midAngle = (startAngle + endAngle) / 2;
            const midPointX = cx + r * Math.cos(midAngle);
            const midPointY = cy + r * Math.sin(midAngle);
            if (Math.abs(cadPoint.x - midPointX) < tolerance && Math.abs(cadPoint.y - midPointY) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "mid",
                    index: -1
                };
            }
            break;
        }
        case "POINT": {
            const [px, py] = nums;
            if (Math.abs(cadPoint.x - px) < tolerance && Math.abs(cadPoint.y - py) < tolerance) {
                return {
                    primitiveId: primitive.id,
                    type: "point",
                    index: 0
                };
            }
            break;
        }
    }

    return null;
}

export function editPrimitiveViaControlPoint(
    primitive: SketchPrimitive,
    controlPoint: ActiveControlPoint,
    newCadPoint: Vec2
): SketchPrimitive {
    const nums = primitive.params.slice();

    switch (primitive.type) {
        case "CIRCLE":
            if (controlPoint.type === "center") {
                nums[0] = newCadPoint.x;
                nums[1] = newCadPoint.y;
            } else if (controlPoint.type === "radius") {
                nums[2] = Math.max(1, newCadPoint.x - nums[0]);
            }
            break;
        case "LINE":
            if (controlPoint.type === "start") {
                nums[0] = newCadPoint.x;
                nums[1] = newCadPoint.y;
            } else if (controlPoint.type === "end") {
                nums[2] = newCadPoint.x;
                nums[3] = newCadPoint.y;
            }
            break;
        case "ARC":
            if (controlPoint.type === "center") {
                nums[0] = newCadPoint.x;
                nums[1] = newCadPoint.y;
            } else if (controlPoint.type === "radius") {
                const dx = newCadPoint.x - nums[0];
                const dy = newCadPoint.y - nums[1];
                nums[2] = Math.max(1, Math.sqrt(dx * dx + dy * dy));
            } else if (controlPoint.type === "start") {
                nums[3] = Math.atan2(newCadPoint.y - nums[1], newCadPoint.x - nums[0]);
            } else if (controlPoint.type === "end") {
                nums[4] = Math.atan2(newCadPoint.y - nums[1], newCadPoint.x - nums[0]);
            } else if (controlPoint.type === "mid") {
                const angle = Math.atan2(newCadPoint.y - nums[1], newCadPoint.x - nums[0]);
                nums[3] = Math.min(nums[3], angle);
                nums[4] = Math.max(nums[4], angle);
            }
            break;
        case "POINT":
            if (controlPoint.type === "point") {
                nums[0] = newCadPoint.x;
                nums[1] = newCadPoint.y;
            }
            break;
    }

    return {
        ...primitive,
        params: nums
    };
}

export function dragPrimitiveTo(primitive: SketchPrimitive, newCadPoint: Vec2, dragOffset: Vec2): SketchPrimitive {
    const nums = primitive.params.slice();

    switch (primitive.type) {
        case "CIRCLE": {
            const dx = newCadPoint.x - (nums[0] + dragOffset.x);
            const dy = newCadPoint.y - (nums[1] + dragOffset.y);
            nums[0] += dx;
            nums[1] += dy;
            break;
        }
        case "LINE": {
            const dx = newCadPoint.x - (nums[0] + dragOffset.x);
            const dy = newCadPoint.y - (nums[1] + dragOffset.y);
            nums[0] += dx;
            nums[1] += dy;
            nums[2] += dx;
            nums[3] += dy;
            break;
        }
        case "ARC": {
            const dx = newCadPoint.x - (nums[0] + dragOffset.x);
            const dy = newCadPoint.y - (nums[1] + dragOffset.y);
            nums[0] += dx;
            nums[1] += dy;
            break;
        }
        case "POINT": {
            const dx = newCadPoint.x - (nums[0] + dragOffset.x);
            const dy = newCadPoint.y - (nums[1] + dragOffset.y);
            nums[0] += dx;
            nums[1] += dy;
            break;
        }
        default:
            break;
    }

    return {
        ...primitive,
        params: nums
    };
}

function boundingBoxFromPoints(points: Vec2[]): BoundingBox {
    return points.reduce(
        (acc, point) => ({
            minX: Math.min(acc.minX, point.x),
            minY: Math.min(acc.minY, point.y),
            maxX: Math.max(acc.maxX, point.x),
            maxY: Math.max(acc.maxY, point.y)
        }),
        {
            minX: Number.POSITIVE_INFINITY,
            minY: Number.POSITIVE_INFINITY,
            maxX: Number.NEGATIVE_INFINITY,
            maxY: Number.NEGATIVE_INFINITY
        }
    );
}

export function getPrimitiveBoundingBox(primitive: SketchPrimitive): BoundingBox {
    const nums = primitive.params;
    switch (primitive.type) {
        case "POINT": {
            const [px, py] = nums;
            return {
                minX: px,
                minY: py,
                maxX: px,
                maxY: py
            };
        }
        case "LINE": {
            const [x1, y1, x2, y2] = nums;
            return {
                minX: Math.min(x1, x2),
                minY: Math.min(y1, y2),
                maxX: Math.max(x1, x2),
                maxY: Math.max(y1, y2)
            };
        }
        case "CIRCLE": {
            const [cx, cy, r] = nums;
            return {
                minX: cx - r,
                minY: cy - r,
                maxX: cx + r,
                maxY: cy + r
            };
        }
        case "ARC": {
            const [cx, cy, r, startAngle, endAngle] = nums;
            const baseAngles = [startAngle, endAngle, 0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
            const anglesInSweep = baseAngles.filter(angle => isAngleInSweep(angle, startAngle, endAngle));
            const points: Vec2[] = anglesInSweep.map(angle => ({
                x: cx + r * Math.cos(angle),
                y: cy + r * Math.sin(angle)
            }));
            points.push({ x: cx + r * Math.cos(startAngle), y: cy + r * Math.sin(startAngle) });
            points.push({ x: cx + r * Math.cos(endAngle), y: cy + r * Math.sin(endAngle) });
            return boundingBoxFromPoints(points);
        }
        default:
            return {
                minX: 0,
                minY: 0,
                maxX: 0,
                maxY: 0
            };
    }
}

export function isBoundingBoxInside(target: BoundingBox, container: BoundingBox): boolean {
    return (
        target.minX >= container.minX &&
        target.maxX <= container.maxX &&
        target.minY >= container.minY &&
        target.maxY <= container.maxY
    );
}

export function doesBoundingBoxIntersect(a: BoundingBox, b: BoundingBox): boolean {
    return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}
