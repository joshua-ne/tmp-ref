import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Layout, Space, Typography, message } from "antd";
import "./sketcherCompact.css";
import {
    type SketchDocument,
    type SketchPrimitiveType,
    type Vec2,
    type ViewState,
    createEmptyDocument,
    createInitialViewState,
    fitViewToDocument,
    setCanvasSize,
    toCadPoint
} from "@ns-cad/sketcher-core";
import {
    type SketcherData,
    type HistoryState,
    buildJsonFromData,
    cloneData,
    parseJsonToData
} from "./sketcherJson";
import {
    type ActiveControlPoint,
    createPrimitiveAt,
    dragPrimitiveTo,
    editPrimitiveViaControlPoint,
    findPrimitiveAtPoint,
    hitControlPoint,
    doesBoundingBoxIntersect,
    getPrimitiveBoundingBox,
    isBoundingBoxInside
} from "./sketcherGeometry";
import { drawSketch } from "./sketcherDrawing";
import {
    type ConstraintRow,
    type PrimitiveRow,
    type PropertyValues,
    type SkippedConstraintRow,
    type SkippedPrimitiveRow,
    type ToolType
} from "./SketcherPageTypes";
import { SketcherSidePanel } from "./SketcherSidePanel";

const { Sider, Content } = Layout;
const { Text } = Typography;

function drawSelectionOverlay(
    ctx: CanvasRenderingContext2D,
    selection: { start: Vec2; end: Vec2 }
): void {
    const { start, end } = selection;
    const isWindowSelection = end.x >= start.x && end.y >= start.y;
    const minX = Math.min(start.x, end.x);
    const minY = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);

    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = isWindowSelection ? "#1890ff" : "#2ecc71";
    ctx.fillStyle = isWindowSelection ? "rgba(24, 144, 255, 0.1)" : "rgba(46, 204, 113, 0.12)";
    if (!isWindowSelection) {
        ctx.setLineDash([6, 4]);
    }
    ctx.beginPath();
    ctx.rect(minX, minY, width, height);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

const SketcherPage: React.FC = () => {
    const [data, setData] = useState<SketcherData>({
        document: null,
        constraints: [],
        sidecars: {}
    });
    const [view, setView] = useState<ViewState>(() => createInitialViewState());
    const [hoverPrimitiveId, setHoverPrimitiveId] = useState<number | null>(null);
    const [selectedPrimitiveIds, setSelectedPrimitiveIds] = useState<number[]>([]);
    const [highlightPrimitiveIds, setHighlightPrimitiveIds] = useState<number[]>([]);
    const [statusText, setStatusText] = useState<string>("就绪 - 请加载图纸数据");
    const [jsonInput, setJsonInput] = useState<string>("");
    const [jsonOutput, setJsonOutput] = useState<string>("");
    const [cursorCadPoint, setCursorCadPoint] = useState<Vec2 | null>(null);
    const [hoverInfo, setHoverInfo] = useState<string>("");
    const [selectionBox, setSelectionBox] = useState<{ start: Vec2; end: Vec2 } | null>(null);
    const [activeTool, setActiveTool] = useState<ToolType>(null);
    const [propertyValues, setPropertyValues] = useState<PropertyValues>({});
    const [activeSideTabKey, setActiveSideTabKey] = useState<string>("json");
    const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

    const historyRef = useRef<HistoryState>({
        undoStack: [],
        redoStack: []
    });

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const canvasContainerRef = useRef<HTMLDivElement | null>(null);
    const isPanningRef = useRef(false);
    const panStartRef = useRef<Vec2 | null>(null);
    const isDraggingRef = useRef(false);
    const dragSelectionRef = useRef<number[]>([]);
    const dragOffsetsRef = useRef<Map<number, Vec2>>(new Map<number, Vec2>());
    const activeControlPointRef = useRef<ActiveControlPoint | null>(null);
    const geometryDirtyRef = useRef(false);
    const isSelectingRef = useRef(false);
    const selectionStartRef = useRef<Vec2 | null>(null);

    const document = data.document;
    const primarySelectedId = selectedPrimitiveIds[0] ?? null;

    const primitivesRows: PrimitiveRow[] = useMemo(() => {
        if (!document) {
            return [];
        }
        return document.primitives.map(primitive => {
            const nums = primitive.params;
            const numsTextFull = nums.map(num => (typeof num === "number" ? num.toFixed(2) : String(num))).join(", ");
            const numsPreviewParts = nums.slice(0, 4).map(num => (typeof num === "number" ? num.toFixed(2) : String(num)));
            const numsPreview = nums.length > 4 ? `${numsPreviewParts.join(", ")} …` : numsPreviewParts.join(", ");

            return {
                key: primitive.id,
                id: primitive.id,
                type: primitive.type,
                paramsPreview: numsPreview || "—",
                isConstruction: primitive.isConstruction
            };
        });
    }, [document]);

    const constraintsRows: ConstraintRow[] = useMemo(() => {
        return data.constraints.map((constraint: any, index: number) => {
            const refs = Array.isArray(constraint.refs) ? constraint.refs : [];
            const refIds = refs
                .map((ref: any) => (Array.isArray(ref) ? ref[0] : null))
                .filter((id: any) => id !== null && id !== "" && id !== 0 && id !== "external");
            const refsLabel = refIds.length ? refIds.join(", ") : "—";
            const refsTitle = refs.length ? JSON.stringify(refs) : "无引用";

            const cvals = Array.isArray(constraint.cvals) ? constraint.cvals : [];
            const cvalsFull = cvals.map((val: any) => (typeof val === "number" ? val.toFixed(2) : String(val))).join(", ");
            const cvalsPreviewParts = cvals.slice(0, 3).map((val: any) => (typeof val === "number" ? val.toFixed(2) : String(val)));
            const cvalsPreview = cvals.length > 3 ? `${cvalsPreviewParts.join(", ")} …` : (cvalsPreviewParts.join(", ") || "无");

            return {
                key: index,
                index,
                type: constraint.ctype || "",
                refsLabel,
                refsTitle,
                valuesPreview: cvalsPreview,
                valuesTitle: cvalsFull,
                raw: constraint
            };
        });
    }, [data.constraints]);

    const skippedPrimitiveRows: SkippedPrimitiveRow[] = useMemo(() => {
        const list = data.sidecars?.skipped_primitives;
        if (!Array.isArray(list)) {
            return [];
        }
        return list.map((item: any, index: number) => ({
            key: index,
            oid: item.oid != null ? String(item.oid) : "N/A",
            type: item.ptype || "N/A",
            reason: item.reason || "未知"
        }));
    }, [data.sidecars]);

    const skippedConstraintRows: SkippedConstraintRow[] = useMemo(() => {
        const list = data.sidecars?.skipped_constraints;
        if (!Array.isArray(list)) {
            return [];
        }
        return list.map((item: any, index: number) => ({
            key: index,
            index,
            type: item.ctype || "N/A",
            refs: JSON.stringify(item.refs ?? []),
            reason: item.reason || "未知"
        }));
    }, [data.sidecars]);

    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            const target = event.target as HTMLElement | null;
            if (target) {
                const tagName = target.tagName;
                const isEditable = tagName === "INPUT" || tagName === "TEXTAREA" || (target as any).isContentEditable;
                if (isEditable) {
                    return;
                }
            }
            const ctrl = event.ctrlKey || event.metaKey;
            if (!ctrl) {
                return;
            }
            const key = event.key.toLowerCase();
            if (key === "z") {
                event.preventDefault();
                handleUndo();
            } else if (key === "y") {
                event.preventDefault();
                handleRedo();
            }
        }

        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        const container = canvasContainerRef.current;
        if (!canvas || !container) {
            return;
        }

        function resizeCanvas() {
            // 在全屏模式下，我们需要特殊处理画布大小
            if (isFullscreen) {
                const rect = container.getBoundingClientRect();
                // 获取视口的实际可用大小
                const viewportHeight = window.innerHeight;
                
                // 减去全屏容器的padding和边框
                const width = Math.max(rect.width, 100);
                const availableHeight = viewportHeight - 100; // 减去top和bottom的8px
                
                // 确保画布大小不超过可用空间
                canvas.width = width;
                canvas.height = availableHeight;
                
                // 同时更新容器的样式
                container.style.height = `${availableHeight}px`;
            } else {
                // 非全屏模式下的原有逻辑
                const rect = container.getBoundingClientRect();
                const width = Math.max(rect.width, 100);
                const height = Math.max(rect.height, 100);
                canvas.width = width;
                canvas.height = height;
            }
            setView(prev => setCanvasSize(prev, canvas.width, canvas.height));
        }

        // 立即执行一次调整
        resizeCanvas();
        
        // 添加resize事件监听
        window.addEventListener("resize", resizeCanvas);
        
        // 在全屏模式变化时，更新一次画布大小
        handleFitToScreen();
        
        return () => {
            window.removeEventListener("resize", resizeCanvas);
        };
    }, [isFullscreen]);

    useEffect(() => {
        drawSketch(canvasRef.current, view, document, selectedPrimitiveIds, hoverPrimitiveId, highlightPrimitiveIds);

        if (selectionBox) {
            const canvas = canvasRef.current;
            if (!canvas) {
                return;
            }
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                return;
            }
            drawSelectionOverlay(ctx, selectionBox);
        }
    }, [view, document, selectedPrimitiveIds, hoverPrimitiveId, highlightPrimitiveIds, selectionBox]);

    useEffect(() => {
        if (!document || selectedPrimitiveIds.length !== 1) {
            setPropertyValues({});
            return;
        }
        const selectedId = selectedPrimitiveIds[0];
        const primitive = document.primitives.find(p => p.id === selectedId);
        if (!primitive) {
            setPropertyValues({});
            return;
        }

        const values: PropertyValues = {
            isConstruction: primitive.isConstruction
        };

        switch (primitive.type) {
            case "CIRCLE":
                values.cx = primitive.params[0];
                values.cy = primitive.params[1];
                values.radius = primitive.params[2];
                break;
            case "LINE":
                values.x1 = primitive.params[0];
                values.y1 = primitive.params[1];
                values.x2 = primitive.params[2];
                values.y2 = primitive.params[3];
                break;
            case "ARC":
                values.cx = primitive.params[0];
                values.cy = primitive.params[1];
                values.radius = primitive.params[2];
                values.startAngle = primitive.params[3];
                values.endAngle = primitive.params[4];
                break;
            case "POINT":
                values.px = primitive.params[0];
                values.py = primitive.params[1];
                break;
            default:
                break;
        }

        setPropertyValues(values);
    }, [document, selectedPrimitiveIds]);

    useEffect(() => {
        if (!document || hoverPrimitiveId == null) {
            setHoverInfo("");
            return;
        }
        const primitive = document.primitives.find(p => p.id === hoverPrimitiveId);
        if (!primitive) {
            setHoverInfo("");
            return;
        }
        setHoverInfo(`${primitive.type} ${primitive.id}`);
    }, [document, hoverPrimitiveId]);

    function applyDataChange(updater: (prev: SketcherData) => SketcherData, statusMessage?: string) {
        setData(prev => {
            const next = updater(prev);
            const history = historyRef.current;
            history.undoStack.push(cloneData(next));
            if (history.undoStack.length > 100) {
                history.undoStack.shift();
            }
            history.redoStack.length = 0;
            setJsonOutput(buildJsonFromData(next));
            if (statusMessage) {
                setStatusText(statusMessage);
            }
            return next;
        });
    }

    function applyGeometryChange(updater: (prev: SketcherData) => SketcherData, statusMessage?: string) {
        setData(prev => {
            const next = updater(prev);
            geometryDirtyRef.current = true;
            setJsonOutput(buildJsonFromData(next));
            if (statusMessage) {
                setStatusText(statusMessage);
            }
            return next;
        });
    }

    function handleLoadFromJson() {
        if (!jsonInput.trim()) {
            message.warning("请输入 JSON 数据");
            return;
        }
        try {
            const parsed = parseJsonToData(jsonInput);
            setData(parsed);
            setJsonOutput(buildJsonFromData(parsed));
            historyRef.current.undoStack = [cloneData(parsed)];
            historyRef.current.redoStack = [];
            setSelectedPrimitiveIds([]);
            setHoverPrimitiveId(null);
            setHighlightPrimitiveIds([]);
            dragSelectionRef.current = [];
            dragOffsetsRef.current = new Map<number, Vec2>();
            isDraggingRef.current = false;
            activeControlPointRef.current = null;
            setStatusText("CAD 图纸已加载 - 直接编辑模式已启用");
            setActiveSideTabKey("data");
            setView(prev => fitViewToDocument(prev, parsed.document));
        } catch (error: any) {
            message.error(`JSON 格式错误: ${error?.message ?? String(error)}`);
        }
    }

    function handleUndo() {
        const history = historyRef.current;
        if (history.undoStack.length <= 1) {
            return;
        }
        const current = history.undoStack.pop();
        if (!current) {
            return;
        }
        history.redoStack.push(current);
        const previous = history.undoStack[history.undoStack.length - 1];
        setData(previous);
        setJsonOutput(buildJsonFromData(previous));
        setStatusText("已撤销");
    }

    function handleRedo() {
        const history = historyRef.current;
        if (!history.redoStack.length) {
            return;
        }
        const snapshot = history.redoStack.pop();
        if (!snapshot) {
            return;
        }
        history.undoStack.push(snapshot);
        setData(snapshot);
        setJsonOutput(buildJsonFromData(snapshot));
        setStatusText("已重做");
    }

    function finalizeSelectionBox() {
        if (!isSelectingRef.current || !selectionStartRef.current) {
            setSelectionBox(null);
            isSelectingRef.current = false;
            selectionStartRef.current = null;
            return;
        }

        const start = selectionStartRef.current;
        const end = selectionBox?.end ?? start;
        const isWindowSelection = end.x >= start.x && end.y >= start.y;

        if (!document) {
            setSelectedPrimitiveIds([]);
            setSelectionBox(null);
            isSelectingRef.current = false;
            selectionStartRef.current = null;
            setStatusText("框选未选中任何元素");
            return;
        }

        const cadStart = toCadPoint(view, start);
        const cadEnd = toCadPoint(view, end);
        const selectionBounds = {
            minX: Math.min(cadStart.x, cadEnd.x),
            minY: Math.min(cadStart.y, cadEnd.y),
            maxX: Math.max(cadStart.x, cadEnd.x),
            maxY: Math.max(cadStart.y, cadEnd.y)
        };

        const selectedIds = document.primitives
            .filter(primitive => {
                const bbox = getPrimitiveBoundingBox(primitive);
                return isWindowSelection
                    ? isBoundingBoxInside(bbox, selectionBounds)
                    : doesBoundingBoxIntersect(bbox, selectionBounds);
            })
            .map(p => p.id);

        setSelectedPrimitiveIds(selectedIds);
        setActiveSideTabKey(selectedIds.length === 1 ? "props" : "data");
        setStatusText(
            selectedIds.length
                ? `框选(${isWindowSelection ? "包含" : "碰触"})选中 ${selectedIds.length} 个元素`
                : "框选未选中任何元素"
        );
        dragSelectionRef.current = [];
        dragOffsetsRef.current = new Map<number, Vec2>();
        isDraggingRef.current = false;
        isSelectingRef.current = false;
        selectionStartRef.current = null;
        setSelectionBox(null);
    }

    function handleDeleteSelected() {
        if (!document || !selectedPrimitiveIds.length) {
            return;
        }
        const idsToDelete = new Set(selectedPrimitiveIds);
        applyDataChange(prev => {
            if (!prev.document) {
                return prev;
            }
            const remainingPrimitives = prev.document.primitives.filter(p => !idsToDelete.has(p.id));
            const remainingConstraints = (prev.constraints || []).filter((constraint: any) => {
                const refs = Array.isArray(constraint.refs) ? constraint.refs : [];
                return !refs.some((ref: any) => Array.isArray(ref) && idsToDelete.has(ref[0]));
            });
            return {
                document: {
                    ...prev.document,
                    primitives: remainingPrimitives
                },
                constraints: remainingConstraints,
                sidecars: prev.sidecars
            };
        }, `已删除元素 ID: ${selectedPrimitiveIds.join(", ")}`);
        setSelectedPrimitiveIds([]);
        setHighlightPrimitiveIds([]);
    }

    function handleFitToScreen() {
        setView(prev => {
            if (!document) {
                return prev;
            }
            const next = fitViewToDocument(prev, document);
            return next;
        });
        setStatusText("视图已缩放以适配图元");
    }

    function handleCanvasMouseMove(event: React.MouseEvent<HTMLCanvasElement>) {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const rect = canvas.getBoundingClientRect();
        const canvasPoint: Vec2 = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
        const cadPoint = toCadPoint(view, canvasPoint);
        setCursorCadPoint(cadPoint);

        if (isSelectingRef.current && selectionStartRef.current) {
            setSelectionBox({
                start: selectionStartRef.current,
                end: canvasPoint
            });
            return;
        }

        if (isPanningRef.current && panStartRef.current) {
            const previous = panStartRef.current;
            const dx = canvasPoint.x - previous.x;
            const dy = canvasPoint.y - previous.y;
            panStartRef.current = canvasPoint;
            setView(prev => ({
                ...prev,
                offsetX: prev.offsetX + dx,
                offsetY: prev.offsetY + dy
            }));
            return;
        }

        if (isDraggingRef.current) {
            const activeControlPoint = activeControlPointRef.current;
            const dragSelection = dragSelectionRef.current;

            if (activeControlPoint && document) {
                applyGeometryChange(prev => {
                    if (!prev.document) {
                        return prev;
                    }
                    const nextPrimitives = prev.document.primitives.map(primitive => {
                        if (primitive.id !== activeControlPoint.primitiveId) {
                            return primitive;
                        }
                        return editPrimitiveViaControlPoint(primitive, activeControlPoint, cadPoint);
                    });
                    return {
                        document: {
                            ...prev.document,
                            primitives: nextPrimitives
                        },
                        constraints: prev.constraints,
                            sidecars: prev.sidecars
                    };
                }, `拖动${activeControlPoint.type}控制点`);
                return;
            }

            if (dragSelection.length && document) {
                const dragOffsets = dragOffsetsRef.current;
                applyGeometryChange(prev => {
                    if (!prev.document) {
                        return prev;
                    }
                    const nextPrimitives = prev.document.primitives.map(primitive => {
                        const dragOffset = dragOffsets.get(primitive.id);
                        return dragOffset ? dragPrimitiveTo(primitive, cadPoint, dragOffset) : primitive;
                    });
                    return {
                        document: {
                            ...prev.document,
                            primitives: nextPrimitives
                        },
                        constraints: prev.constraints,
                        sidecars: prev.sidecars
                    };
                }, dragSelection.length > 1 ? "拖拽多个元素" : "拖拽元素");
                return;
            }
        }

        if (!document) {
            setHoverPrimitiveId(null);
            return;
        }

        const primitive = findPrimitiveAtPoint(document, view, canvasPoint);
        setHoverPrimitiveId(primitive ? primitive.id : null);
    }

    function handleCanvasLeave() {
        if (geometryDirtyRef.current) {
            const snapshot = cloneData(data);
            const history = historyRef.current;
            history.undoStack.push(snapshot);
            if (history.undoStack.length > 100) {
                history.undoStack.shift();
            }
            history.redoStack.length = 0;
            geometryDirtyRef.current = false;
        }
        isPanningRef.current = false;
        isDraggingRef.current = false;
        panStartRef.current = null;
        activeControlPointRef.current = null;
        dragSelectionRef.current = [];
        dragOffsetsRef.current = new Map<number, Vec2>();
        isSelectingRef.current = false;
        selectionStartRef.current = null;
        setSelectionBox(null);
        setHoverPrimitiveId(null);
        setCursorCadPoint(null);
    }

    function handleCanvasMouseDown(event: React.MouseEvent<HTMLCanvasElement>) {
        event.preventDefault();
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const rect = canvas.getBoundingClientRect();
        const canvasPoint: Vec2 = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };

        const isMiddleButton = event.button === 1;
        const shouldPan = isMiddleButton || (event.button === 0 && event.altKey);

        if (activeTool && event.button === 0) {
            if (!document) {
                const newDoc = createEmptyDocument("doc-1");
                const newPrimitive = createPrimitiveAt(activeTool, view, canvasPoint, newDoc);
                newDoc.primitives.push(newPrimitive);
                const nextData: SketcherData = {
                    document: newDoc,
                    constraints: [],
                    sidecars: {}
                };
                setData(nextData);
                setJsonOutput(buildJsonFromData(nextData));
                historyRef.current.undoStack.push(cloneData(nextData));
                historyRef.current.redoStack = [];
                setSelectedPrimitiveIds([newPrimitive.id]);
                setActiveTool(null);
                setActiveSideTabKey("props");
                setStatusText(`已添加新元素: ${activeTool} ${newPrimitive.id}`);
                return;
            }

            applyDataChange(prev => {
                const currentDoc = prev.document ?? createEmptyDocument("doc-1");
                const newPrimitive = createPrimitiveAt(activeTool, view, canvasPoint, currentDoc);
                const updatedDoc: SketchDocument = {
                    ...currentDoc,
                    primitives: [...currentDoc.primitives, newPrimitive]
                };
                setSelectedPrimitiveIds([newPrimitive.id]);
                return {
                    document: updatedDoc,
                    constraints: prev.constraints,
                    sidecars: prev.sidecars
                };
            }, `已添加新元素: ${activeTool}`);
            setActiveTool(null);
            setActiveSideTabKey("props");
            return;
        }

        if (shouldPan) {
            isPanningRef.current = true;
            panStartRef.current = canvasPoint;
            setStatusText("拖动视图");
            return;
        }

        if (!document) {
            return;
        }

        if (primarySelectedId != null && selectedPrimitiveIds.length === 1) {
            const selectedPrimitive = document.primitives.find(primitive => primitive.id === primarySelectedId);
            if (selectedPrimitive) {
                const controlPoint = hitControlPoint(view, selectedPrimitive, canvasPoint);
                if (controlPoint) {
                    activeControlPointRef.current = controlPoint;
                    isDraggingRef.current = true;
                    setStatusText(`拖动${controlPoint.type}控制点`);
                    return;
                }
            }
        }

        const primitive = findPrimitiveAtPoint(document, view, canvasPoint);
        if (primitive) {
            const multiSelect = event.ctrlKey || event.metaKey || event.shiftKey;
            let nextSelection: number[] = [];
            const isAlreadySelected = selectedPrimitiveIds.includes(primitive.id);
            if (multiSelect) {
                if (isAlreadySelected) {
                    nextSelection = selectedPrimitiveIds.filter(id => id !== primitive.id);
                } else {
                    nextSelection = [...selectedPrimitiveIds, primitive.id];
                }
            } else if (selectedPrimitiveIds.length > 1 && isAlreadySelected) {
                nextSelection = selectedPrimitiveIds.slice();
            } else {
                nextSelection = [primitive.id];
            }

            setSelectedPrimitiveIds(nextSelection);
            setActiveSideTabKey(nextSelection.length ? "props" : "data");

            if (nextSelection.length && nextSelection.includes(primitive.id)) {
                const cadPoint = toCadPoint(view, canvasPoint);
                const offsets = new Map<number, Vec2>();
                nextSelection.forEach(id => {
                    const target = document.primitives.find(p => p.id === id);
                    if (target) {
                        offsets.set(id, {
                            x: cadPoint.x - target.params[0],
                            y: cadPoint.y - target.params[1]
                        });
                    }
                });
                dragSelectionRef.current = Array.from(offsets.keys());
                dragOffsetsRef.current = offsets;
                isDraggingRef.current = dragSelectionRef.current.length > 0;
                if (isDraggingRef.current) {
                    const selectedCount = dragSelectionRef.current.length;
                    const status =
                        selectedCount > 1
                            ? `选中 ${selectedCount} 个元素 - 拖拽可一起移动`
                            : `选中元素: ${primitive.type} ${primitive.id} - 拖拽可移动，拖拽控制点可编辑，按住 Shift/Ctrl 可多选`;
                    setStatusText(status);
                } else {
                    setStatusText(`选中元素: ${primitive.type} ${primitive.id} - 按住 Shift/Ctrl 可多选`);
                }
            } else {
                dragSelectionRef.current = [];
                dragOffsetsRef.current = new Map<number, Vec2>();
                isDraggingRef.current = false;
                setStatusText(
                    nextSelection.length
                        ? `选中元素: ${primitive.type} ${primitive.id} - 按住 Shift/Ctrl 可多选`
                        : "未选中任何元素"
                );
            }
        } else {
            isSelectingRef.current = true;
            selectionStartRef.current = canvasPoint;
            setSelectionBox({ start: canvasPoint, end: canvasPoint });
            setHighlightPrimitiveIds([]);
            setStatusText("框选: 拖动绘制选择框");
        }
    }

    function handleCanvasMouseUp() {
        if (isSelectingRef.current) {
            finalizeSelectionBox();
        }

        if (geometryDirtyRef.current) {
            const snapshot = cloneData(data);
            const history = historyRef.current;
            history.undoStack.push(snapshot);
            if (history.undoStack.length > 100) {
                history.undoStack.shift();
            }
            history.redoStack.length = 0;
            geometryDirtyRef.current = false;
        }
        isPanningRef.current = false;
        isDraggingRef.current = false;
        panStartRef.current = null;
        activeControlPointRef.current = null;
        dragSelectionRef.current = [];
        dragOffsetsRef.current = new Map<number, Vec2>();
        isSelectingRef.current = false;
        selectionStartRef.current = null;
        setSelectionBox(null);
    }

    function handleWheel(event: React.WheelEvent<HTMLCanvasElement>) {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const rect = canvas.getBoundingClientRect();
        const canvasPoint: Vec2 = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
        const cadPoint = toCadPoint(view, canvasPoint);
        const zoomFactor = event.deltaY > 0 ? 0.8 : 1.2;
        setView(prev => {
            let scale = prev.scale * zoomFactor;
            scale = Math.max(0.1, Math.min(50, scale));
            const offsetX = canvasPoint.x - cadPoint.x * scale;
            const offsetY = canvasPoint.y + cadPoint.y * scale;
            return {
                ...prev,
                scale,
                offsetX,
                offsetY
            };
        });
    }

    function handlePrimitiveRowHover(id: number | null) {
        if (id == null) {
            setHighlightPrimitiveIds([]);
        } else {
            setHighlightPrimitiveIds([id]);
        }
    }

    function handleConstraintRowHover(row: ConstraintRow | null) {
        if (!row) {
            setHighlightPrimitiveIds([]);
            return;
        }
        const refs = Array.isArray(row.raw?.refs) ? row.raw.refs : [];
        const refIds = refs
            .map((ref: any) => (Array.isArray(ref) ? ref[0] : null))
            .filter((id: any) => typeof id === "number");
        setHighlightPrimitiveIds(refIds);
    }

    function handleConstraintRowClick(row: ConstraintRow) {
        const refs = Array.isArray(row.raw?.refs) ? row.raw.refs : [];
        const refIds = refs
            .map((ref: any) => (Array.isArray(ref) ? ref[0] : null))
            .filter((id: any) => typeof id === "number");
        if (!refIds.length || !document) {
            return;
        }
        const element = document.primitives.find(p => p.id === refIds[0]);
        if (element) {
            setSelectedPrimitiveIds([element.id]);
            setHighlightPrimitiveIds(refIds);
            setStatusText(`选中约束相关的元素: ${element.type} ${element.id}`);
        }
    }

    function handlePropertyNumberChange(key: keyof PropertyValues, value: number | null) {
        setPropertyValues(prev => ({
            ...prev,
            [key]: value ?? undefined
        }));
    }

    function handlePropertyCheckboxChange(checked: boolean) {
        setPropertyValues(prev => ({
            ...prev,
            isConstruction: checked
        }));
    }

    function handleApplyProperties() {
        if (!document || primarySelectedId == null || selectedPrimitiveIds.length !== 1) {
            setStatusText("请选择单个元素以编辑属性");
            return;
        }
        const currentValues = propertyValues;
        applyDataChange(prev => {
            if (!prev.document) {
                return prev;
            }
            const nextPrimitives = prev.document.primitives.map(primitive => {
                if (primitive.id !== primarySelectedId) {
                    return primitive;
                }
                const nextParams = primitive.params.slice();
                switch (primitive.type) {
                    case "CIRCLE":
                        nextParams[0] = currentValues.cx ?? nextParams[0];
                        nextParams[1] = currentValues.cy ?? nextParams[1];
                        nextParams[2] = currentValues.radius ?? nextParams[2];
                        break;
                    case "LINE":
                        nextParams[0] = currentValues.x1 ?? nextParams[0];
                        nextParams[1] = currentValues.y1 ?? nextParams[1];
                        nextParams[2] = currentValues.x2 ?? nextParams[2];
                        nextParams[3] = currentValues.y2 ?? nextParams[3];
                        break;
                    case "ARC":
                        nextParams[0] = currentValues.cx ?? nextParams[0];
                        nextParams[1] = currentValues.cy ?? nextParams[1];
                        nextParams[2] = currentValues.radius ?? nextParams[2];
                        nextParams[3] = currentValues.startAngle ?? nextParams[3];
                        nextParams[4] = currentValues.endAngle ?? nextParams[4];
                        break;
                    case "POINT":
                        nextParams[0] = currentValues.px ?? nextParams[0];
                        nextParams[1] = currentValues.py ?? nextParams[1];
                        break;
                    default:
                        break;
                }
                return {
                    ...primitive,
                    params: nextParams,
                    isConstruction: Boolean(currentValues.isConstruction)
                };
            });
            return {
                document: {
                    ...prev.document,
                    primitives: nextPrimitives
                },
                constraints: prev.constraints,
                sidecars: prev.sidecars
            };
        }, "元素属性已更新");
    }

    function handleActiveToolChange(tool: SketchPrimitiveType) {
        setActiveTool(prev => (prev === tool ? null : tool));
    }

    return (
        <Layout id="sketcher-layout" style={{ height: "100vh", fontSize: 11 }}>
            <Sider
                id="sketcher-side-panel"
                width={420}
                theme="light"
                style={{
                    borderRight: "1px solid #f0f0f0",
                    padding: 4,
                    overflow: "auto",
                    fontSize: 10
                }}
            >
                    <SketcherSidePanel
                        document={document}
                        constraintsRows={constraintsRows}
                        skippedPrimitiveRows={skippedPrimitiveRows}
                        skippedConstraintRows={skippedConstraintRows}
                        primitivesRows={primitivesRows}
                        jsonInput={jsonInput}
                        jsonOutput={jsonOutput}
                        activeSideTabKey={activeSideTabKey}
                        selectedPrimitiveIds={selectedPrimitiveIds}
                        highlightPrimitiveIds={highlightPrimitiveIds}
                        propertyValues={propertyValues}
                        onChangeSideTab={setActiveSideTabKey}
                        onChangeJsonInput={setJsonInput}
                        onLoadFromJson={handleLoadFromJson}
                        onPrimitiveRowHover={handlePrimitiveRowHover}
                        onPrimitiveRowClick={(id, type) => {
                            setSelectedPrimitiveIds([id]);
                            setStatusText(`选中元素: ${type} ${id}`);
                        }}
                        onConstraintRowHover={handleConstraintRowHover}
                        onConstraintRowClick={handleConstraintRowClick}
                        onPropertyNumberChange={handlePropertyNumberChange}
                        onPropertyCheckboxChange={handlePropertyCheckboxChange}
                        onApplyProperties={handleApplyProperties}
                    />
                </Sider>
            <Content
                id="sketcher-main-content"
                style={{
                    padding: 4,
                    overflow: "hidden",
                    fontSize: 11,
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                    minHeight: 0
                }}
            >
                {!isFullscreen && (
                    <div id="sketcher-canvas-col" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                        <Card
                            id="sketcher-canvas-card"
                            size="small"
                            style={{ flex: 1, display: "flex", flexDirection: "column" }}
                            bodyStyle={{ padding: 6, display: "flex", flexDirection: "column", flex: 1 }}
                            title="画布"
                            extra={
                                <Space size="small">
                                    <Button
                                        id="sketcher-tool-line"
                                        size="small"
                                        type={activeTool === "LINE" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("LINE")}
                                        title="LINE"
                                    >
                                        L
                                    </Button>
                                    <Button
                                        id="sketcher-tool-circle"
                                        size="small"
                                        type={activeTool === "CIRCLE" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("CIRCLE")}
                                        title="CIRCLE"
                                    >
                                        C
                                    </Button>
                                    <Button
                                        id="sketcher-tool-arc"
                                        size="small"
                                        type={activeTool === "ARC" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("ARC")}
                                        title="ARC"
                                    >
                                        A
                                    </Button>
                                    <Button
                                        id="sketcher-tool-point"
                                        size="small"
                                        type={activeTool === "POINT" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("POINT")}
                                        title="POINT"
                                    >
                                        P
                                    </Button>
                                    <Button id="sketcher-btn-fit" size="small" onClick={handleFitToScreen}>
                                        自适应视图
                                    </Button>
                                    <Button
                                        id="sketcher-btn-fullscreen"
                                        size="small"
                                        onClick={() => setIsFullscreen(true)}
                                    >
                                        全屏
                                    </Button>
                                </Space>
                            }
                        >
                            <div
                                id="sketcher-canvas-container"
                                ref={canvasContainerRef}
                                style={{
                                    position: "relative",
                                    flex: 1,
                                    minHeight: 0
                                }}
                            >
                                <canvas
                                    id="sketcher-canvas"
                                    ref={canvasRef}
                                    style={{
                                        width: "100%",
                                        height: "100%",
                                        border: "1px solid #e0e0e0",
                                        backgroundColor: "#fff"
                                    }}
                                    onMouseDown={handleCanvasMouseDown}
                                    onMouseMove={handleCanvasMouseMove}
                                    onMouseLeave={handleCanvasLeave}
                                    onMouseUp={handleCanvasMouseUp}
                                    onWheel={handleWheel}
                                />
                            </div>
                            <div
                                id="sketcher-status-bar"
                                style={{ marginTop: 4, display: "flex", justifyContent: "space-between" }}
                            >
                                <Text id="sketcher-status-coords" style={{ fontSize: 12 }}>
                                    坐标:{" "}
                                    {cursorCadPoint
                                        ? `(${cursorCadPoint.x.toFixed(2)}, ${cursorCadPoint.y.toFixed(2)})`
                                        : "(0.00, 0.00)"}
                                </Text>
                                <Text id="sketcher-status-hover" style={{ fontSize: 12 }}>
                                    {hoverInfo ? `悬停: ${hoverInfo}` : "悬停: 无"}
                                </Text>
                                <Text id="sketcher-status-text" style={{ fontSize: 12 }} type="secondary">
                                    {statusText}
                                </Text>
                            </div>
                        </Card>
                    </div>
                )}
            </Content>
            {isFullscreen && (
                <div
                    id="sketcher-canvas-fullscreen-overlay"
                    style={{
                        position: "fixed",
                        inset: 0,
                        zIndex: 2000,
                        backgroundColor: "#000"
                    }}
                >
                    <div
                        id="sketcher-canvas-fullscreen-container"
                        style={{
                            position: "absolute",
                            top: 8,
                            left: 8,
                            right: 8,
                            bottom: 8
                        }}
                    >
                        <Card
                            id="sketcher-canvas-fullscreen-card"
                            size="small"
                            style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}
                            bodyStyle={{ padding: 6, display: "flex", flexDirection: "column", flex: 1 }}
                            title="画布"
                            extra={
                                <Space size="small">
                                    <Button
                                        size="small"
                                        type={activeTool === "LINE" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("LINE")}
                                        title="LINE"
                                    >
                                        L
                                    </Button>
                                    <Button
                                        size="small"
                                        type={activeTool === "CIRCLE" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("CIRCLE")}
                                        title="CIRCLE"
                                    >
                                        C
                                    </Button>
                                    <Button
                                        size="small"
                                        type={activeTool === "ARC" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("ARC")}
                                        title="ARC"
                                    >
                                        A
                                    </Button>
                                    <Button
                                        size="small"
                                        type={activeTool === "POINT" ? "primary" : "default"}
                                        onClick={() => handleActiveToolChange("POINT")}
                                        title="POINT"
                                    >
                                        P
                                    </Button>
                                    <Button id="sketcher-fullscreen-btn-fit" size="small" onClick={handleFitToScreen}>
                                        自适应视图
                                    </Button>
                                    <Button
                                        id="sketcher-fullscreen-btn-exit"
                                        size="small"
                                        onClick={() => setIsFullscreen(false)}
                                    >
                                        退出全屏
                                    </Button>
                                </Space>
                            }
                        >
                            <div
                                id="sketcher-canvas-container-fullscreen"
                                ref={canvasContainerRef}
                                style={{
                                    position: "relative",
                                    flex: 1
                                }}
                            >
                                <canvas
                                    id="sketcher-canvas-fullscreen"
                                    ref={canvasRef}
                                    style={{
                                        width: "100%",
                                        height: "100%",
                                        border: "1px solid #666",
                                        backgroundColor: "#fff"
                                    }}
                                    onMouseDown={handleCanvasMouseDown}
                                    onMouseMove={handleCanvasMouseMove}
                                    onMouseLeave={handleCanvasLeave}
                                    onMouseUp={handleCanvasMouseUp}
                                    onWheel={handleWheel}
                                />
                            </div>
                            <div
                                id="sketcher-status-bar-fullscreen"
                                style={{ marginTop: 4, display: "flex", justifyContent: "space-between" }}
                            >
                                <Text id="sketcher-status-coords-fullscreen" style={{ fontSize: 12 }}>
                                    坐标:{" "}
                                    {cursorCadPoint
                                        ? `(${cursorCadPoint.x.toFixed(2)}, ${cursorCadPoint.y.toFixed(2)})`
                                        : "(0.00, 0.00)"}
                                </Text>
                                <Text id="sketcher-status-hover-fullscreen" style={{ fontSize: 12 }}>
                                    {hoverInfo ? `悬停: ${hoverInfo}` : "悬停: 无"}
                                </Text>
                                <Text
                                    id="sketcher-status-text-fullscreen"
                                    style={{ fontSize: 12 }}
                                    type="secondary"
                                >
                                    {statusText}
                                </Text>
                            </div>
                        </Card>
                    </div>
                </div>
            )}
        </Layout>
    );
};

export default SketcherPage;