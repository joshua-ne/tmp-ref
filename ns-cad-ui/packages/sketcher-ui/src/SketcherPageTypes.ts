import type { SketchPrimitiveType } from "@ns-cad/sketcher-core";

export type PrimitiveRow = {
    key: number;
    id: number;
    type: string;
    paramsPreview: string;
    isConstruction: boolean;
};

export type ConstraintRow = {
    key: number;
    index: number;
    type: string;
    refsLabel: string;
    refsTitle: string;
    valuesPreview: string;
    valuesTitle: string;
    raw: any;
};

export type SkippedPrimitiveRow = {
    key: number;
    oid: string;
    type: string;
    reason: string;
};

export type SkippedConstraintRow = {
    key: number;
    index: number;
    type: string;
    refs: string;
    reason: string;
};

export type PropertyValues = {
    cx?: number;
    cy?: number;
    radius?: number;
    x1?: number;
    y1?: number;
    x2?: number;
    y2?: number;
    startAngle?: number;
    endAngle?: number;
    px?: number;
    py?: number;
    isConstruction?: boolean;
};

export type ToolType = SketchPrimitiveType | null;

