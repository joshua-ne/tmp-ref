import {
    type SketchDocument,
    type SketchPrimitive,
    type SketchPrimitiveType,
    createEmptyDocument
} from "@ns-cad/sketcher-core";

export type SketcherData = {
    document: SketchDocument | null;
    constraints: any[];
    sidecars: {
        skipped_primitives?: any[];
        skipped_constraints?: any[];
        // 预留扩展字段
        [key: string]: any;
    };
};

export type HistoryState = {
    undoStack: SketcherData[];
    redoStack: SketcherData[];
};

export function cloneData(data: SketcherData): SketcherData {
    return JSON.parse(JSON.stringify(data)) as SketcherData;
}

function mapPrimitiveFromRaw(raw: any, fallbackId: number): SketchPrimitive {
    const id = typeof raw?.oid === "number" ? raw.oid : fallbackId;
    const type = (raw?.ptype ?? "LINE") as SketchPrimitiveType;
    const params = Array.isArray(raw?.nums) ? raw.nums.slice() : [];
    const isConstruction = Boolean(raw?.is_construction);
    return {
        id,
        type,
        params,
        isConstruction
    };
}

function mapPrimitiveToRaw(primitive: SketchPrimitive): any {
    return {
        oid: primitive.id,
        ptype: primitive.type,
        nums: primitive.params.slice(),
        is_construction: primitive.isConstruction
    };
}

export function parseJsonToData(jsonText: string): SketcherData {
    const raw = JSON.parse(jsonText);
    const rawPrimitives = Array.isArray(raw.primitives) ? raw.primitives : [];
    const primitives: SketchPrimitive[] = rawPrimitives.map((p: any, index: number) => mapPrimitiveFromRaw(p, index + 1));

    const document: SketchDocument = raw.id
        ? {
            id: String(raw.id),
            primitives
        }
        : createEmptyDocument("doc-1");

    document.primitives = primitives;

    const constraints = Array.isArray(raw.constraints) ? raw.constraints : [];
    const sidecars = raw.sidecars && typeof raw.sidecars === "object" ? raw.sidecars : {};

    return {
        document,
        constraints,
        sidecars
    };
}

export function buildJsonFromData(data: SketcherData): string {
    const { document, constraints, sidecars } = data;
    const result: any = {};

    if (document) {
        result.id = document.id;
        result.primitives = document.primitives.map(mapPrimitiveToRaw);
    } else {
        result.primitives = [];
    }

    if (constraints && constraints.length > 0) {
        result.constraints = constraints;
    }

    if (sidecars && (sidecars.skipped_primitives || sidecars.skipped_constraints)) {
        result.sidecars = sidecars;
    }

    return JSON.stringify(result, null, 2);
}

