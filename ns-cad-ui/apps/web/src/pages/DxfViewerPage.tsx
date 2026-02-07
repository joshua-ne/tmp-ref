import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Alert, Button, Card, Col, Empty, Form, Input, InputNumber, Modal, Row, Select, Slider, Space, Spin, Tag, Typography, Upload, message, Radio, Dropdown, Layout, Tooltip, Divider, Switch, Badge, Segmented, Progress, Drawer, Menu } from "antd";
import { DownloadOutlined, EyeOutlined, ReloadOutlined, SaveOutlined, UndoOutlined, CopyOutlined, SettingOutlined, PlusOutlined, LineOutlined, NodeIndexOutlined, HarmonyOSOutlined, RadiusBottomleftOutlined, HolderOutlined, ZoomInOutlined, ZoomOutOutlined, ArrowsAltOutlined, BorderOutlined, MediumOutlined, BorderInnerOutlined, RadiusSettingOutlined, ScissorOutlined, ExpandOutlined, FileOutlined, FolderOpenOutlined, SearchOutlined, AimOutlined, AppstoreOutlined, BlockOutlined, CalculatorOutlined, CloudDownloadOutlined, QuestionCircleOutlined, ToolOutlined, FileTextOutlined, FileImageOutlined, FileAddOutlined, LinkOutlined, RotateRightOutlined, ShrinkOutlined, ColumnWidthOutlined, ColumnHeightOutlined, DragOutlined, DeleteOutlined } from "@ant-design/icons";
import type { RcFile } from "antd/es/upload";
import type { UploadChangeParam, UploadFile } from "antd/es/upload/interface";

// ================= 类型定义 =================
type ViewerState = "idle" | "loading" | "ready" | "error";
type EditOperationType = "MOVE_ENTITY" | "EDIT_TEXT" | "SCALE_ENTITY" | "UPDATE_PROPERTIES" | "CREATE_ENTITY" | "UPDATE_GEOMETRY" | "UPDATE_ARC" | "DELETE_ENTITY";
type ControlPointType = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'line-start' | 'line-end' | 'arc-center' | 'arc-radius' | 'arc-start' | 'arc-end';
type TransformMode = 'none' | 'move' | 'scale';
type CreationMode = 'none' | 'line' | 'circle' | 'arc' | 'point' | 'polyline' | 'text';
type ToolMode = 'select' | 'move' | 'copy' | 'rotate' | 'scale' | 'trim' | 'extend' | 'offset' | 'mirror' | 'stretch' | 'array';
type DrawingUnits = 'mm' | 'cm' | 'm' | 'inch' | 'ft';

interface PreviewMeta { name: string; source: "dxf" | "dwg"; endpoint?: string; sizeLabel?: string; docId?: string; version?: number; }
interface EditOperation { opId: string; type: EditOperationType; entityId: string; payload: any; }
interface EntityProperties { layer?: string; color?: string; lineWeight?: number; lineType?: string; visible?: boolean; locked?: boolean; opacity?: number; geometryData?: string; }
interface UiModelEntity { entityId: string; type: string; layer: string; visible: boolean; uiGeom: { x: number; y: number; scale: number; }; uiText: { content: string; fontSize: number; } | null; geometryDetails: any; bounds?: { left: number; top: number; right: number; bottom: number; } | null; properties: EntityProperties; }
interface UiModel { docId: string; version: number; entities: UiModelEntity[]; }
interface ControlPoint { id: string; type: ControlPointType; worldX: number; worldY: number; screenX: number; screenY: number; }
interface TransformState { mode: TransformMode; controlPointType?: ControlPointType; startWorldX: number; startWorldY: number; startScale: number; startEntityPositions: Record<string, { x: number, y: number }>; startEntityScales: Record<string, number>; pivotWorldX: number; pivotWorldY: number; accumulatedScale: number; }
interface GridConfig { enabled: boolean; size: number; color: string; opacity: number; snap: boolean; }
interface AlignmentGuide { type: 'vertical' | 'horizontal' | 'center'; position: number; entityIds: string[]; snapDistance: number; }
interface DrawingTemplate { name: string; size: { width: number; height: number }; units: DrawingUnits; scale: number; }
interface CreationState { mode: CreationMode; points: Array<{ x: number, y: number }>; previewEntity: UiModelEntity | null; creatingEntityId: string | null; step: number; options: any; }
interface ToolState { mode: ToolMode; active: boolean; options: any; }
interface HistoryEntry { id: string; type: 'OPERATION' | 'BATCH_OPERATIONS' | 'DRAG_START' | 'DRAG_END' | 'TRANSFORM' | 'CREATE' | 'COPY' | 'PASTE' | 'CUT' | 'DELETE'; description: string; timestamp: number; data: any; }

// ================= 常量 =================
const DEFAULT_API_BASE_URL = "http://172.16.2.6:8000/api";
const VIEWER_BACKGROUND_COLOR = "#0f172a";
const ENTITY_COLOR = "#ffffff";
const SELECTED_COLOR = "#fbbf24";
const TEXT_COLOR = "#34d399";
const CREATION_COLOR = "#60a5fa";
const PREVIEW_COLOR = "rgba(96, 165, 250, 0.7)";
const CAD_TO_UI_SCALE = 0.1;
const POINT_BASE_SIZE = 0.01;
const MIN_DETECTABLE_MOVE = 0.0001;
const GRID_SIZE = 1;
const GRID_COLOR = "rgba(255, 255, 255, 0.15)";
const GRID_MAJOR_COLOR = "rgba(255, 255, 255, 0.3)";
const GRID_MAJOR_INTERVAL = 5;
const ALIGNMENT_GUIDE_COLOR = "#60a5fa";
const ALIGNMENT_SNAP_DISTANCE = 5;
const maxHistorySize = 50;

const { Title, Paragraph, Text } = Typography;
const { Dragger } = Upload;
const { useForm } = Form;
const { Header, Sider, Content } = Layout;

// ================= 辅助函数 =================
const getDefaultApiBaseUrl = () => import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;
const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
const generateId = () => `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
const showFeaturePending = (featureName: string) => message.info(`${featureName}功能待完善`);

// ================= 渲染器类 =================

class UiModelRenderer {
    private container: HTMLDivElement;
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private scale: number = 1;
    private offsetX: number = 0;
    private offsetY: number = 0;
    private isPanning: boolean = false;
    private lastPanX: number = 0;
    private lastPanY: number = 0;
    private isAltPanning: boolean = false;
    private lastAltPanX: number = 0;
    private lastAltPanY: number = 0;
    private gridEnabled: boolean = true;

    constructor(container: HTMLDivElement) {
        this.container = container;
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d')!;
        this.setupCanvas();
        this.setupEvents();
    }

    private setupCanvas() {
        const rect = this.container.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
        this.canvas.style.position = 'absolute';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.zIndex = '1';
        this.container.appendChild(this.canvas);
    }

    private setupEvents() {
        this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.canvas.addEventListener('wheel', this.handleWheel.bind(this));
        this.canvas.addEventListener('touchstart', this.handleTouchStart.bind(this));
        this.canvas.addEventListener('touchmove', this.handleTouchMove.bind(this));
        this.canvas.addEventListener('touchend', this.handleTouchEnd.bind(this));
    }

    private handleMouseDown(e: MouseEvent) {
        if (e.altKey) {
            this.isAltPanning = true;
            this.lastAltPanX = e.clientX;
            this.lastAltPanY = e.clientY;
            this.canvas.style.cursor = 'grab';
            e.preventDefault();
            return;
        }
        this.isPanning = true;
        this.lastPanX = e.clientX;
        this.lastPanY = e.clientY;
        this.canvas.style.cursor = 'grabbing';
    }

    private handleMouseUp() {
        this.isPanning = false;
        this.isAltPanning = false;
        this.canvas.style.cursor = 'default';
    }

    private handleWheel(e: WheelEvent) {
        e.preventDefault();
        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const mouseX = e.offsetX, mouseY = e.offsetY;
        const worldX = (mouseX - this.canvas.width / 2 - this.offsetX) / this.scale;
        const worldY = (mouseY - this.canvas.height / 2 - this.offsetY) / this.scale;
        this.scale *= zoomFactor;
        this.scale = Math.max(0.001, Math.min(1000, this.scale));
        this.offsetX = mouseX - this.canvas.width / 2 - worldX * this.scale;
        this.offsetY = mouseY - this.canvas.height / 2 - worldY * this.scale;
        return true;
    }

    private handleTouchStart(e: TouchEvent) {
        if (e.touches.length === 1) {
            e.preventDefault();
            this.isPanning = true;
            this.lastPanX = e.touches[0].clientX;
            this.lastPanY = e.touches[0].clientY;
        }
    }

    private handleTouchMove(e: TouchEvent) {
        if (e.touches.length === 1 && this.isPanning) {
            e.preventDefault();
            const dx = e.touches[0].clientX - this.lastPanX, dy = e.touches[0].clientY - this.lastPanY;
            this.offsetX += dx; this.offsetY += dy;
            this.lastPanX = e.touches[0].clientX; this.lastPanY = e.touches[0].clientY;
            return true;
        }
        return false;
    }

    private handleTouchEnd() { this.isPanning = false; this.isAltPanning = false; }

    public getScale(): number { return this.scale; }
    public getOffsetX(): number { return this.offsetX; }
    public getOffsetY(): number { return this.offsetY; }
    public setScale(scale: number) { this.scale = Math.max(0.001, Math.min(1000, scale)); }
    public setOffset(x: number, y: number) { this.offsetX = x; this.offsetY = y; }
    public handleAltPanMove(dx: number, dy: number) {
        if (this.isAltPanning) { this.offsetX += dx; this.offsetY += dy; return true; }
        return false;
    }
    public setAltPanning(enabled: boolean, startX: number, startY: number) {
        this.isAltPanning = enabled;
        if (enabled) { this.lastAltPanX = startX; this.lastAltPanY = startY; this.canvas.style.cursor = 'grab'; }
        else { this.canvas.style.cursor = 'default'; }
    }
    public updateAltPanStart(x: number, y: number) { this.lastAltPanX = x; this.lastAltPanY = y; }
    public worldToScreen(worldX: number, worldY: number): { x: number, y: number } {
        return {
            x: worldX * this.scale + this.canvas.width / 2 + this.offsetX,
            y: worldY * this.scale + this.canvas.height / 2 + this.offsetY
        };
    }
    public screenToWorld(x: number, y: number): { x: number; y: number } {
        return {
            x: (x - this.canvas.width / 2 - this.offsetX) / this.scale,
            y: (y - this.canvas.height / 2 - this.offsetY) / this.scale
        };
    }

    public getEntitiesInBox(box: { startX: number, startY: number, endX: number, endY: number }, uiModel: UiModel): string[] {
        const minX = Math.min(box.startX, box.endX), maxX = Math.max(box.startX, box.endX);
        const minY = Math.min(box.startY, box.endY), maxY = Math.max(box.startY, box.endY);
        const selectedIds: string[] = [];
        uiModel.entities.forEach(entity => {
            if (!entity.visible) return;
            const bounds = this.getEntityBounds(entity);
            if (!bounds) return;
            if (bounds.left >= minX && bounds.right <= maxX && bounds.bottom >= minY && bounds.top <= maxY) {
                selectedIds.push(entity.entityId);
            }
        });
        return selectedIds;
    }

    public getEntityBounds(entity: UiModelEntity) { return this.calculateEntityBounds(entity); }

    private calculateEntityBounds(entity: UiModelEntity) {
        switch (entity.type) {
            case 'CIRCLE':
                const radius = entity.geometryDetails?.radius || 1;
                return { left: entity.uiGeom.x - radius, right: entity.uiGeom.x + radius, bottom: entity.uiGeom.y - radius, top: entity.uiGeom.y + radius };
            case 'ARC':
                const arcRadius = entity.geometryDetails?.radius || 1;
                const startAngle = entity.geometryDetails?.startAngle || 0;
                const endAngle = entity.geometryDetails?.endAngle || 360;
                const scaledArcRadius = arcRadius * (entity.uiGeom.scale || 1);
                const startRad = (startAngle * Math.PI) / 180, endRad = (endAngle * Math.PI) / 180;
                const points = [];
                const steps = 20;
                for (let i = 0; i <= steps; i++) {
                    const angle = startRad + (endRad - startRad) * (i / steps);
                    points.push({ x: entity.uiGeom.x + Math.cos(angle) * scaledArcRadius, y: entity.uiGeom.y + Math.sin(angle) * scaledArcRadius });
                }
                let AminX = Infinity, AminY = Infinity, AmaxX = -Infinity, AmaxY = -Infinity;
                points.forEach(point => {
                    AminX = Math.min(AminX, point.x); AminY = Math.min(AminY, point.y);
                    AmaxX = Math.max(AmaxX, point.x); AmaxY = Math.max(AmaxY, point.y);
                });
                const AstartX = entity.uiGeom.x + Math.cos(startRad) * scaledArcRadius;
                const AstartY = entity.uiGeom.y + Math.sin(startRad) * scaledArcRadius;
                const AendX = entity.uiGeom.x + Math.cos(endRad) * scaledArcRadius;
                const AendY = entity.uiGeom.y + Math.sin(endRad) * scaledArcRadius;
                AminX = Math.min(AminX, AstartX, AendX); AminY = Math.min(AminY, AstartY, AendY);
                AmaxX = Math.max(AmaxX, AstartX, AendX); AmaxY = Math.max(AmaxY, AstartY, AendY);
                AminX = Math.min(AminX, entity.uiGeom.x); AminY = Math.min(AminY, entity.uiGeom.y);
                AmaxX = Math.max(AmaxX, entity.uiGeom.x); AmaxY = Math.max(AmaxY, entity.uiGeom.y);
                if (AminX === Infinity || AmaxX === -Infinity) return null;
                return { left: AminX, bottom: AminY, right: AmaxX, top: AmaxY };
            case 'LWPOLYLINE':
                if (!entity.geometryDetails?.points || entity.geometryDetails.points.length === 0) return null;
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                entity.geometryDetails.points.forEach((point: any) => {
                    minX = Math.min(minX, point.x); minY = Math.min(minY, point.y);
                    maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y);
                });
                if (minX === Infinity || maxX === -Infinity) return null;
                return { left: minX, bottom: minY, right: maxX, top: maxY };
            case 'LINE':
                const startX = entity.geometryDetails?.startX || entity.uiGeom.x;
                const startY = entity.geometryDetails?.startY || entity.uiGeom.y;
                const endX = entity.geometryDetails?.endX || entity.uiGeom.x;
                const endY = entity.geometryDetails?.endY || entity.uiGeom.y;
                const LminX = Math.min(startX, endX), LmaxX = Math.max(startX, endX);
                const LminY = Math.min(startY, endY), LmaxY = Math.max(startY, endY);
                const tolerance = 2 / this.scale;
                return { left: LminX - tolerance, right: LmaxX + tolerance, bottom: LminY - tolerance, top: LmaxY + tolerance };
            case 'TEXT': case 'MTEXT':
                if (!entity.uiText) return null;
                const content = entity.uiText.content || '';
                const fontSize = (entity.uiText.fontSize || 1) * CAD_TO_UI_SCALE;
                const scaledFontSize = fontSize * (entity.uiGeom.scale || 1);
                if (entity.type === 'MTEXT') {
                    const lines = content.split('\n');
                    const lineHeight = scaledFontSize * 1.2;
                    this.ctx.save();
                    this.ctx.font = `${scaledFontSize}px Arial, "Microsoft YaHei", sans-serif`;
                    let maxTextWidth = 0;
                    lines.forEach(line => {
                        if (line.trim()) {
                            const metrics = this.ctx.measureText(line);
                            maxTextWidth = Math.max(maxTextWidth, metrics.width);
                        }
                    });
                    this.ctx.restore();
                    const totalHeight = lines.length * lineHeight;
                    if (maxTextWidth === 0 && totalHeight === 0) return null;
                    const left = entity.uiGeom.x;
                    const yAnchor = entity.uiGeom.y;
                    const visualTop = yAnchor - lineHeight;
                    const visualBottom = visualTop + totalHeight;
                    const tolerance = 2 / this.scale;
                    return { left: left - tolerance, right: left + maxTextWidth + tolerance, bottom: visualTop - tolerance, top: visualBottom + tolerance };
                } else {
                    this.ctx.save();
                    this.ctx.font = `${scaledFontSize}px Arial, "Microsoft YaHei", sans-serif`;
                    const textMetrics = this.ctx.measureText(content);
                    const textWidth = textMetrics.width;
                    const textHeight = scaledFontSize * 1.2;
                    const left = entity.uiGeom.x, bottom = entity.uiGeom.y, top = entity.uiGeom.y - textHeight;
                    this.ctx.restore();
                    const tolerance = 2 / this.scale;
                    return { left: left - tolerance, right: left + textWidth + tolerance, bottom: top - tolerance, top: bottom + tolerance };
                }
            case 'POINT':
                const pointEntityScale = entity.uiGeom.scale || 1;
                const pointWorldSize = POINT_BASE_SIZE * pointEntityScale;
                return { left: entity.uiGeom.x - pointWorldSize, right: entity.uiGeom.x + pointWorldSize, bottom: entity.uiGeom.y - pointWorldSize, top: entity.uiGeom.y + pointWorldSize };
            default: return null;
        }
    }

    public renderGrid() {
        if (!this.gridEnabled) return;
        this.ctx.save();
        const baseLineWidth = 0.3, lineWidth = baseLineWidth / this.scale;
        const worldTopLeft = this.screenToWorld(0, 0), worldBottomRight = this.screenToWorld(this.canvas.width, this.canvas.height);
        const startX = Math.floor(worldTopLeft.x / GRID_SIZE) * GRID_SIZE, startY = Math.floor(worldTopLeft.y / GRID_SIZE) * GRID_SIZE;
        const endX = Math.ceil(worldBottomRight.x / GRID_SIZE) * GRID_SIZE, endY = Math.ceil(worldBottomRight.y / GRID_SIZE) * GRID_SIZE;
        for (let x = startX; x <= endX; x += GRID_SIZE) {
            const screenX = x * this.scale + this.canvas.width / 2 + this.offsetX;
            if (Math.abs(x) % (GRID_SIZE * GRID_MAJOR_INTERVAL) === 0) {
                this.ctx.strokeStyle = GRID_MAJOR_COLOR; this.ctx.lineWidth = lineWidth * 1.5;
            } else { this.ctx.strokeStyle = GRID_COLOR; this.ctx.lineWidth = lineWidth; }
            this.ctx.beginPath();
            this.ctx.moveTo(screenX, 0); this.ctx.lineTo(screenX, this.canvas.height); this.ctx.stroke();
        }
        for (let y = startY; y <= endY; y += GRID_SIZE) {
            const screenY = y * this.scale + this.canvas.height / 2 + this.offsetY;
            if (Math.abs(y) % (GRID_SIZE * GRID_MAJOR_INTERVAL) === 0) {
                this.ctx.strokeStyle = GRID_MAJOR_COLOR; this.ctx.lineWidth = lineWidth * 1.5;
            } else { this.ctx.strokeStyle = GRID_COLOR; this.ctx.lineWidth = lineWidth; }
            this.ctx.beginPath();
            this.ctx.moveTo(0, screenY); this.ctx.lineTo(this.canvas.width, screenY); this.ctx.stroke();
        }
        this.ctx.restore();
    }

    public renderControlPoints(entities: UiModelEntity[], selectedIds: string[]) {
        if (!selectedIds.length) return;
        this.ctx.save();
        if (selectedIds.length === 1) {
            const entity = entities.find(e => e.entityId === selectedIds[0]);
            if (entity) {
                if (entity.type === 'POINT') { this.renderPointControlPoints(entity); this.ctx.restore(); return; }
                if (entity.type === 'LINE') { this.renderLineControlPoints(entity); this.ctx.restore(); return; }
                if (entity.type === 'ARC') { this.renderArcControlPoints(entity); this.ctx.restore(); return; }
            }
        }
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        entities.forEach(entity => {
            if (!selectedIds.includes(entity.entityId)) return;
            const bounds = this.getEntityBounds(entity);
            if (!bounds) return;
            minX = Math.min(minX, bounds.left); minY = Math.min(minY, bounds.bottom);
            maxX = Math.max(maxX, bounds.right); maxY = Math.max(maxY, bounds.top);
        });
        if (minX === Infinity) { this.ctx.restore(); return; }
        this.ctx.strokeStyle = SELECTED_COLOR; this.ctx.lineWidth = 1 / this.scale; this.ctx.setLineDash([5, 5]);
        const screenMin = this.worldToScreen(minX, minY), screenMax = this.worldToScreen(maxX, maxY);
        this.ctx.strokeRect(screenMin.x, screenMin.y, screenMax.x - screenMin.x, screenMax.y - screenMin.y);
        const controlPoints = [
            { type: 'top-left' as ControlPointType, x: minX, y: maxY },
            { type: 'top-right' as ControlPointType, x: maxX, y: maxY },
            { type: 'bottom-left' as ControlPointType, x: minX, y: minY },
            { type: 'bottom-right' as ControlPointType, x: maxX, y: minY }
        ];
        controlPoints.forEach(point => {
            const screenPos = this.worldToScreen(point.x, point.y);
            this.ctx.fillStyle = '#ffffff'; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 6, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.fillStyle = '#3b82f6'; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 4, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.strokeStyle = 'rgba(255, 255,255, 0.5)'; this.ctx.lineWidth = 1; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 6, 0, Math.PI * 2); this.ctx.stroke();
        });
        this.ctx.restore();
    }

    private renderLineControlPoints(entity: UiModelEntity) {
        const points = this.getLineActualPoints(entity); if (!points) return;
        const controlPoints = [
            { type: 'line-start', x: points.start.x, y: points.start.y, label: 'S' },
            { type: 'line-end', x: points.end.x, y: points.end.y, label: 'E' }
        ];
        controlPoints.forEach(point => {
            const screenPos = this.worldToScreen(point.x, point.y);
            this.ctx.fillStyle = '#ffffff'; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 6, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.fillStyle = point.type === 'line-start' ? '#10b981' : '#f59e0b'; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 4, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.fillStyle = '#ffffff'; this.ctx.font = '10px Arial'; this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle'; this.ctx.fillText(point.label, screenPos.x, screenPos.y);
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'; this.ctx.lineWidth = 1; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 6, 0, Math.PI * 2); this.ctx.stroke();
        });
    }

    private renderPointControlPoints(entity: UiModelEntity) {
        const screenPos = this.worldToScreen(entity.uiGeom.x, entity.uiGeom.y);
        this.ctx.fillStyle = '#ffffff'; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 4, 0, Math.PI * 2); this.ctx.fill();
        this.ctx.fillStyle = SELECTED_COLOR; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 2, 0, Math.PI * 2); this.ctx.fill();
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'; this.ctx.lineWidth = 0.5; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 4, 0, Math.PI * 2); this.ctx.stroke();
    }

    private renderArcControlPoints(entity: UiModelEntity) {
        const radius = (entity.geometryDetails?.radius || 1) * (entity.uiGeom.scale || 1);
        const startAngle = entity.geometryDetails?.startAngle || 0, endAngle = entity.geometryDetails?.endAngle || 90;
        const center = this.worldToScreen(entity.uiGeom.x, entity.uiGeom.y);
        const midAngle = (startAngle + endAngle) / 2, midRad = (-midAngle * Math.PI) / 180;
        const radiusPointX = entity.uiGeom.x + Math.cos(midRad) * radius, radiusPointY = entity.uiGeom.y + Math.sin(midRad) * radius;
        const radiusPoint = this.worldToScreen(radiusPointX, radiusPointY);
        const startRad = (-startAngle * Math.PI) / 180, startPointX = entity.uiGeom.x + Math.cos(startRad) * radius, startPointY = entity.uiGeom.y + Math.sin(startRad) * radius;
        const startPoint = this.worldToScreen(startPointX, startPointY);
        const endRad = (-endAngle * Math.PI) / 180, endPointX = entity.uiGeom.x + Math.cos(endRad) * radius, endPointY = entity.uiGeom.y + Math.sin(endRad) * radius;
        const endPoint = this.worldToScreen(endPointX, endPointY);
        const controlPoints = [
            { type: 'top-left' as ControlPointType, point: center, label: 'C', color: '#10b981' },
            { type: 'top-right' as ControlPointType, point: radiusPoint, label: 'R', color: '#3b82f6' },
            { type: 'bottom-left' as ControlPointType, point: startPoint, label: 'S', color: '#f59e0b' },
            { type: 'bottom-right' as ControlPointType, point: endPoint, label: 'E', color: '#ef4444' }
        ];
        controlPoints.forEach((cp) => {
            this.ctx.fillStyle = '#ffffff'; this.ctx.beginPath(); this.ctx.arc(cp.point.x, cp.point.y, 6, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.fillStyle = cp.color; this.ctx.beginPath(); this.ctx.arc(cp.point.x, cp.point.y, 4, 0, Math.PI * 2); this.ctx.fill();
            this.ctx.fillStyle = '#ffffff'; this.ctx.font = '10px Arial'; this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle'; this.ctx.fillText(cp.label, cp.point.x, cp.point.y);
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'; this.ctx.lineWidth = 1; this.ctx.beginPath(); this.ctx.arc(cp.point.x, cp.point.y, 6, 0, Math.PI * 2); this.ctx.stroke();
        });
    }

    public renderAlignmentGuides(guides: AlignmentGuide[]) {
        if (!guides.length) return;
        this.ctx.save();
        guides.forEach(guide => {
            this.ctx.strokeStyle = ALIGNMENT_GUIDE_COLOR; this.ctx.lineWidth = 0.5 / this.scale; this.ctx.setLineDash([5, 5]);
            if (guide.type === 'horizontal') {
                const screenY = guide.position * this.scale + this.canvas.height / 2 + this.offsetY;
                this.ctx.beginPath(); this.ctx.moveTo(0, screenY); this.ctx.lineTo(this.canvas.width, screenY); this.ctx.stroke();
            } else if (guide.type === 'vertical') {
                const screenX = guide.position * this.scale + this.canvas.width / 2 + this.offsetX;
                this.ctx.beginPath(); this.ctx.moveTo(screenX, 0); this.ctx.lineTo(screenX, this.canvas.height); this.ctx.stroke();
            }
        });
        this.ctx.restore();
    }

    public getControlPointAt(x: number, y: number, entities: UiModelEntity[], selectedIds: string[]): ControlPoint | null {
        if (selectedIds.length === 1) {
            const entity = entities.find(e => e.entityId === selectedIds[0]);
            if (entity) {
                if (entity.type === 'POINT') {
                    const pointControlPoint = this.getPointControlPointAt(x, y, entity);
                    if (pointControlPoint) return pointControlPoint;
                }
                if (entity.type === 'LINE') {
                    const lineControlPoint = this.getLineControlPointAt(x, y, entity);
                    if (lineControlPoint) return lineControlPoint;
                }
                if (entity.type === 'ARC') {
                    const arcControlPoint = this.getArcControlPointAt(x, y, entity);
                    if (arcControlPoint) return arcControlPoint;
                }
            }
        }
        return this.getBoundingBoxControlPointAt(x, y, entities, selectedIds);
    }

    private getLineControlPointAt(x: number, y: number, entity: UiModelEntity): ControlPoint | null {
        const points = this.getLineActualPoints(entity); if (!points) return null;
        const controlPoints = [
            { type: 'line-start' as ControlPointType, x: points.start.x, y: points.start.y, hitRadius: 10 },
            { type: 'line-end' as ControlPointType, x: points.end.x, y: points.end.y, hitRadius: 10 }
        ];
        for (const point of controlPoints) {
            const screenPos = this.worldToScreen(point.x, point.y);
            const distance = Math.sqrt(Math.pow(x - screenPos.x, 2) + Math.pow(y - screenPos.y, 2));
            const hitRadius = point.hitRadius || 8;
            if (distance <= hitRadius) {
                return { id: `${point.type}-${entity.entityId}`, type: point.type, worldX: point.x, worldY: point.y, screenX: screenPos.x, screenY: screenPos.y };
            }
        }
        return null;
    }

    private getPointControlPointAt(x: number, y: number, entity: UiModelEntity): ControlPoint | null {
        const screenPos = this.worldToScreen(entity.uiGeom.x, entity.uiGeom.y);
        const distance = Math.sqrt(Math.pow(x - screenPos.x, 2) + Math.pow(y - screenPos.y, 2));
        const pointHitRadius = 6;
        if (distance <= pointHitRadius) {
            return { id: `point-center-${entity.entityId}`, type: 'top-left', worldX: entity.uiGeom.x, worldY: entity.uiGeom.y, screenX: screenPos.x, screenY: screenPos.y };
        }
        return null;
    }

    private getArcControlPointAt(x: number, y: number, entity: UiModelEntity): ControlPoint | null {
        const radius = (entity.geometryDetails?.radius || 1) * (entity.uiGeom.scale || 1);
        const startAngle = entity.geometryDetails?.startAngle || 0, endAngle = entity.geometryDetails?.endAngle || 90;
        const centerScreen = this.worldToScreen(entity.uiGeom.x, entity.uiGeom.y);
        if (Math.sqrt(Math.pow(x - centerScreen.x, 2) + Math.pow(y - centerScreen.y, 2)) <= 8) {
            return { id: `arc-center-${entity.entityId}`, type: 'top-left', worldX: entity.uiGeom.x, worldY: entity.uiGeom.y, screenX: centerScreen.x, screenY: centerScreen.y };
        }
        const midAngle = (startAngle + endAngle) / 2, midRad = (-midAngle * Math.PI) / 180;
        const radiusPointX = entity.uiGeom.x + Math.cos(midRad) * radius, radiusPointY = entity.uiGeom.y + Math.sin(midRad) * radius;
        const radiusScreen = this.worldToScreen(radiusPointX, radiusPointY);
        if (Math.sqrt(Math.pow(x - radiusScreen.x, 2) + Math.pow(y - radiusScreen.y, 2)) <= 8) {
            return { id: `arc-radius-${entity.entityId}`, type: 'top-right', worldX: radiusPointX, worldY: radiusPointY, screenX: radiusScreen.x, screenY: radiusScreen.y };
        }
        const startRad = (-startAngle * Math.PI) / 180, startPointX = entity.uiGeom.x + Math.cos(startRad) * radius, startPointY = entity.uiGeom.y + Math.sin(startRad) * radius;
        const startScreen = this.worldToScreen(startPointX, startPointY);
        if (Math.sqrt(Math.pow(x - startScreen.x, 2) + Math.pow(y - startScreen.y, 2)) <= 8) {
            return { id: `arc-start-${entity.entityId}`, type: 'bottom-left', worldX: startPointX, worldY: startPointY, screenX: startScreen.x, screenY: startScreen.y };
        }
        const endRad = (-endAngle * Math.PI) / 180, endPointX = entity.uiGeom.x + Math.cos(endRad) * radius, endPointY = entity.uiGeom.y + Math.sin(endRad) * radius;
        const endScreen = this.worldToScreen(endPointX, endPointY);
        if (Math.sqrt(Math.pow(x - endScreen.x, 2) + Math.pow(y - endScreen.y, 2)) <= 8) {
            return { id: `arc-end-${entity.entityId}`, type: 'bottom-right', worldX: endPointX, worldY: endPointY, screenX: endScreen.x, screenY: endScreen.y };
        }
        return null;
    }

    public getLineActualPoints(entity: UiModelEntity): { start: { x: number, y: number }, end: { x: number, y: number } } | null {
        if (entity.type !== 'LINE') return null;
        const startX = entity.geometryDetails?.startX || entity.uiGeom.x || 0, startY = entity.geometryDetails?.startY || entity.uiGeom.y || 0;
        const endX = entity.geometryDetails?.endX || entity.uiGeom.x || 0, endY = entity.geometryDetails?.endY || entity.uiGeom.y || 0;
        const centerX = entity.uiGeom.x, centerY = entity.uiGeom.y, scale = entity.uiGeom.scale || 1;
        const relativeStartX = startX - centerX, relativeStartY = startY - centerY;
        const relativeEndX = endX - centerX, relativeEndY = endY - centerY;
        const worldStartX = centerX + relativeStartX * scale, worldStartY = centerY + relativeStartY * scale;
        const worldEndX = centerX + relativeEndX * scale, worldEndY = centerY + relativeEndY * scale;
        return { start: { x: worldStartX, y: worldStartY }, end: { x: worldEndX, y: worldEndY } };
    }

    private getBoundingBoxControlPointAt(x: number, y: number, entities: UiModelEntity[], selectedIds: string[]): ControlPoint | null {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        entities.forEach(entity => {
            if (!selectedIds.includes(entity.entityId)) return;
            const bounds = this.getEntityBounds(entity);
            if (!bounds) return;
            minX = Math.min(minX, bounds.left); minY = Math.min(minY, bounds.bottom);
            maxX = Math.max(maxX, bounds.right); maxY = Math.max(maxY, bounds.top);
        });
        if (minX === Infinity) return null;
        const width = maxX - minX, height = maxY - minY;
        const tolerance = Math.max(width * 0.05, height * 0.05, 0.1);
        const controlPoints = [
            { type: 'top-left' as ControlPointType, x: minX, y: maxY, hitRadius: 8 + tolerance / 2 },
            { type: 'top-right' as ControlPointType, x: maxX, y: maxY, hitRadius: 8 + tolerance / 2 },
            { type: 'bottom-left' as ControlPointType, x: minX, y: minY, hitRadius: 8 + tolerance / 2 },
            { type: 'bottom-right' as ControlPointType, x: maxX, y: minY, hitRadius: 8 + tolerance / 2 }
        ];
        for (const point of controlPoints) {
            const screenPos = this.worldToScreen(point.x, point.y);
            const distance = Math.sqrt(Math.pow(x - screenPos.x, 2) + Math.pow(y - screenPos.y, 2));
            const dynamicHitRadius = point.hitRadius || 8;
            if (distance <= dynamicHitRadius) {
                return { id: `${point.type}-${selectedIds.join('-')}`, type: point.type, worldX: point.x, worldY: point.y, screenX: screenPos.x, screenY: screenPos.y };
            }
        }
        return null;
    }

    public render(uiModel: UiModel, selectedEntityIds: string[] = [], showGrid: boolean = true, alignmentGuides: AlignmentGuide[] = [], selectionBox: { startX: number, startY: number, endX: number, endY: number } | null = null, creationState: CreationState | null = null) {
        this.clear(); this.gridEnabled = showGrid;
        this.ctx.fillStyle = VIEWER_BACKGROUND_COLOR; this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        if (showGrid) this.renderGrid();
        this.ctx.save();
        this.ctx.translate(this.canvas.width / 2 + this.offsetX, this.canvas.height / 2 + this.offsetY);
        this.ctx.scale(this.scale, this.scale);
        uiModel.entities.forEach(entity => {
            if (!entity.visible) return;
            const isSelected = selectedEntityIds.includes(entity.entityId);
            this.renderEntityWithStyle(entity, {
                color: isSelected ? SELECTED_COLOR : (entity.properties?.color || ENTITY_COLOR),
                lineWidth: (entity.properties?.lineWeight || 1) * (isSelected ? 0.006 : 0.003),
                opacity: entity.properties?.opacity || 1,
                lineType: isSelected ? 'solid' : (entity.properties?.lineType),
                isSelected
            });
        });
        this.ctx.restore();
        if (alignmentGuides.length > 0) this.renderAlignmentGuides(alignmentGuides);
        if (selectedEntityIds.length > 0) this.renderControlPoints(uiModel.entities, selectedEntityIds);
        if (selectionBox) this.renderSelectionBox(selectionBox);
        if (creationState) this.renderCreationPreview(creationState.previewEntity, creationState.points, creationState.mode, creationState.options);
    }

    private renderEntityWithStyle(entity: UiModelEntity, style: { color: string; lineWidth: number; opacity: number; lineType?: string; isSelected: boolean; }) {
        this.ctx.save();
        this.ctx.globalAlpha = style.opacity; this.ctx.fillStyle = style.color; this.ctx.strokeStyle = style.color; this.ctx.lineWidth = style.lineWidth;
        switch (style.lineType) {
            case 'dashed': this.ctx.setLineDash([5, 3]); break;
            case 'dotted': this.ctx.setLineDash([2, 2]); break;
            case 'dash-dot': this.ctx.setLineDash([5, 2, 2, 2]); break;
            default: this.ctx.setLineDash([]);
        }
        this.ctx.translate(entity.uiGeom.x, entity.uiGeom.y);
        this.ctx.scale(entity.uiGeom.scale || 1, entity.uiGeom.scale || 1);
        this.renderEntity(entity);
        this.ctx.restore();
    }

    private renderSelectionBox(box: { startX: number, startY: number, endX: number, endY: number } | null) {
        if (!box) return;
        this.ctx.save();
        this.ctx.strokeStyle = SELECTED_COLOR; this.ctx.lineWidth = 1 / this.scale; this.ctx.setLineDash([]);
        const startScreen = this.worldToScreen(box.startX, box.startY), endScreen = this.worldToScreen(box.endX, box.endY);
        const x = Math.min(startScreen.x, endScreen.x), y = Math.min(startScreen.y, endScreen.y);
        const width = Math.abs(endScreen.x - startScreen.x), height = Math.abs(endScreen.y - startScreen.y);
        this.ctx.strokeRect(x, y, width, height); this.ctx.fillStyle = 'rgba(59, 130, 246, 0.1)'; this.ctx.fillRect(x, y, width, height);
        this.ctx.restore();
    }

    private renderCreationPreview(entity: UiModelEntity | null, points: Array<{ x: number, y: number }>, mode: CreationMode, options: any = {}) {
        if (!entity && points.length === 0) return;
        this.ctx.save();
        if (points.length > 0) {
            points.forEach((point, index) => {
                const screenPos = this.worldToScreen(point.x, point.y);
                this.ctx.fillStyle = CREATION_COLOR; this.ctx.beginPath(); this.ctx.arc(screenPos.x, screenPos.y, 4, 0, Math.PI * 2); this.ctx.fill();
                this.ctx.fillStyle = '#ffffff'; this.ctx.font = '12px Arial'; this.ctx.textAlign = 'center'; this.ctx.textBaseline = 'middle'; this.ctx.fillText(`${index + 1}`, screenPos.x, screenPos.y - 10);
                if (index > 0 && (mode === 'line' || mode === 'polyline')) {
                    const prevPoint = points[index - 1];
                    const prevScreenPos = this.worldToScreen(prevPoint.x, prevPoint.y);
                    this.ctx.strokeStyle = PREVIEW_COLOR; this.ctx.lineWidth = 1.5 / this.scale; this.ctx.setLineDash([]);
                    this.ctx.beginPath(); this.ctx.moveTo(prevScreenPos.x, prevScreenPos.y); this.ctx.lineTo(screenPos.x, screenPos.y); this.ctx.stroke();
                }
            });
        }
        if (entity) {
            this.ctx.save(); this.ctx.globalAlpha = 0.7; this.ctx.fillStyle = PREVIEW_COLOR; this.ctx.strokeStyle = PREVIEW_COLOR; this.ctx.lineWidth = 1.5 * 0.003; this.ctx.setLineDash([]);
            this.ctx.translate(entity.uiGeom.x * this.scale + this.canvas.width / 2 + this.offsetX, entity.uiGeom.y * this.scale + this.canvas.height / 2 + this.offsetY);
            this.ctx.scale(this.scale * (entity.uiGeom.scale || 1), this.scale * (entity.uiGeom.scale || 1));
            this.renderEntity(entity);
            this.ctx.restore();
        }
        this.ctx.restore();
    }

    public safeRender(uiModel: UiModel | null, selectedEntityIds: string[] = [], showGrid: boolean = true, alignmentGuides: AlignmentGuide[] = [], selectionBox: { startX: number, startY: number, endX: number, endY: number } | null = null, creationState: CreationState | null = null) {
        if (!uiModel) return;
        this.render(uiModel, selectedEntityIds, showGrid, alignmentGuides, selectionBox, creationState);
    }

    private renderEntity(entity: UiModelEntity) {
        try {
            switch (entity.type) {
                case 'CIRCLE': this.renderCircle(entity); break;
                case 'LWPOLYLINE': this.renderPolyline(entity); break;
                case 'TEXT': case 'MTEXT': this.renderText(entity); break;
                case 'ARC': this.renderArc(entity); break;
                case 'LINE': this.renderLine(entity); break;
                case 'POINT': this.renderPoint(entity); break;
                default: // 暂不支持的类型
            }
        } catch (error) { console.error(`渲染实体时出错 ${entity.entityId}:`, error); }
    }

    private renderCircle(entity: UiModelEntity) {
        const radius = entity.geometryDetails?.radius || 1;
        this.ctx.beginPath(); this.ctx.arc(0, 0, radius, 0, 2 * Math.PI); this.ctx.stroke();
    }

    private renderPolyline(entity: UiModelEntity) {
        const points = entity.geometryDetails?.points;
        if (!points || points.length < 2) return;
        this.ctx.beginPath();
        const firstPoint = points[0];
        this.ctx.moveTo(firstPoint.x - entity.uiGeom.x, firstPoint.y - entity.uiGeom.y);
        for (let i = 1; i < points.length; i++) {
            const point = points[i];
            this.ctx.lineTo(point.x - entity.uiGeom.x, point.y - entity.uiGeom.y);
        }
        if (entity.geometryDetails?.isClosed) this.ctx.closePath();
        this.ctx.stroke();
    }

    private renderText(entity: UiModelEntity) {
        if (!entity.uiText) return;
        const fontSize = (entity.uiText.fontSize || 1) * CAD_TO_UI_SCALE;
        if (fontSize <= 0) return;
        let content = entity.uiText.content || '';
        if (entity.type === 'MTEXT') {
            content = content.replace(/\\P/g, '\n').replace(/\\[A-Z][^;]*;/g, '').trim();
        } else {
            content = content.replace(/%%d/g, '°').replace(/%%c/g, 'Ø').replace(/%%p/g, '±').replace(/\\U\+([0-9A-Fa-f]{4})/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)));
        }
        this.ctx.font = `${fontSize}px Arial, "Microsoft YaHei", sans-serif`;
        this.ctx.textAlign = 'left'; this.ctx.textBaseline = 'alphabetic';
        if (entity.type === 'MTEXT') this.renderMText(entity, content, fontSize);
        else this.ctx.fillText(content, 0, 0);
    }

    private renderMText(entity: UiModelEntity, content: string, fontSize: number) {
        const lines = content.split('\n');
        const lineHeight = fontSize * 1.2;
        lines.forEach((line, index) => {
            if (line.trim()) this.ctx.fillText(line, 0, index * lineHeight);
        });
    }

    private renderArc(entity: UiModelEntity) {
        const radius = entity.geometryDetails?.radius ?? 1;
        const startDeg = entity.geometryDetails?.startAngle ?? 0, endDeg = entity.geometryDetails?.endAngle ?? 360;
        const startRad = (-startDeg * Math.PI) / 180, endRad = (-endDeg * Math.PI) / 180;
        this.ctx.beginPath(); this.ctx.arc(0, 0, radius, startRad, endRad, true); this.ctx.stroke();
    }

    private renderLine(entity: UiModelEntity) {
        const startX = entity.geometryDetails?.startX || entity.uiGeom.x || 0, startY = entity.geometryDetails?.startY || entity.uiGeom.y || 0;
        const endX = entity.geometryDetails?.endX || entity.uiGeom.x || 0, endY = entity.geometryDetails?.endY || entity.uiGeom.y || 0;
        const relativeStartX = startX - entity.uiGeom.x, relativeStartY = startY - entity.uiGeom.y;
        const relativeEndX = endX - entity.uiGeom.x, relativeEndY = endY - entity.uiGeom.y;
        this.ctx.beginPath(); this.ctx.moveTo(relativeStartX, relativeStartY); this.ctx.lineTo(relativeEndX, relativeEndY); this.ctx.stroke();
    }

    private renderPoint(entity: UiModelEntity) {
        const entityColor = entity.properties?.color || ENTITY_COLOR;
        this.ctx.fillStyle = entityColor; this.ctx.beginPath();
        const entityScale = entity.uiGeom.scale || 1, worldPointSize = POINT_BASE_SIZE * entityScale;
        this.ctx.arc(0, 0, worldPointSize, 0, Math.PI * 2); this.ctx.fill();
    }

    public clear() { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }
    public resize() {
        const rect = this.container.getBoundingClientRect();
        this.canvas.width = rect.width; this.canvas.height = rect.height;
    }

    public destroy() {
        const events = ['mousedown', 'mouseup', 'wheel', 'touchstart', 'touchmove', 'touchend'];
        events.forEach(event => this.canvas.removeEventListener(event, () => { }));
        if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    }

    public fitToView(uiModel: UiModel) {
        const bounds = this.calculateBounds(uiModel.entities);
        if (!bounds) return;
        const width = bounds.right - bounds.left, height = bounds.top - bounds.bottom;
        if (width === 0 || height === 0 || !isFinite(width) || !isFinite(height)) {
            this.scale = 1; this.offsetX = 0; this.offsetY = 0; return;
        }
        const margin = Math.max(width, height) * 0.1;
        const contentWidth = width + margin * 2, contentHeight = height + margin * 2;
        const scaleX = this.canvas.width / contentWidth, scaleY = this.canvas.height / contentHeight;
        this.scale = Math.min(scaleX, scaleY) * 0.9;
        const centerX = (bounds.left + bounds.right) / 2, centerY = (bounds.bottom + bounds.top) / 2;
        this.offsetX = -centerX * this.scale; this.offsetY = -centerY * this.scale;
    }

    private calculateBounds(entities: UiModelEntity[]) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        let hasVisibleEntities = false;
        entities.forEach(entity => {
            if (!entity.visible) return;
            hasVisibleEntities = true;
            const bounds = this.getEntityBounds(entity);
            if (bounds) {
                minX = Math.min(minX, bounds.left); minY = Math.min(minY, bounds.bottom);
                maxX = Math.max(maxX, bounds.right); maxY = Math.max(maxY, bounds.top);
            }
        });
        if (!hasVisibleEntities || minX === Infinity || maxX === -Infinity) {
            return { left: -10, bottom: -10, right: 10, top: 10 };
        }
        return { left: minX, bottom: minY, right: maxX, top: maxY };
    }

    public getEntityAtPoint(x: number, y: number, uiModel: UiModel): string | null {
        const worldPos = this.screenToWorld(x, y);
        let closestEntityId: string | null = null, closestDistance = Infinity;
        const pickTolerance = 2 / this.scale;
        for (const entity of uiModel.entities) {
            if (!entity.visible) continue;
            const distance = this.getDistanceToEntity(worldPos.x, worldPos.y, entity);
            if (distance < pickTolerance && distance < closestDistance) {
                closestDistance = distance; closestEntityId = entity.entityId;
            }
        }
        return closestEntityId;
    }

    private getDistanceToEntity(x: number, y: number, entity: UiModelEntity): number {
        const tolerance = 2 / this.scale;
        switch (entity.type) {
            case 'CIRCLE':
                const radius = (entity.geometryDetails?.radius || 0) * (entity.uiGeom.scale || 1);
                const distanceToCenter = Math.sqrt(Math.pow(x - entity.uiGeom.x, 2) + Math.pow(y - entity.uiGeom.y, 2));
                return Math.abs(distanceToCenter - radius) - tolerance;
            case 'ARC':
                const arcRadius = (entity.geometryDetails?.radius || 1) * (entity.uiGeom.scale || 1);
                const startAngle = entity.geometryDetails?.startAngle || 0, endAngle = entity.geometryDetails?.endAngle || 360;
                const dx = x - entity.uiGeom.x, dy = y - entity.uiGeom.y;
                const distanceToArcCenter = Math.sqrt(dx * dx + dy * dy);
                const arcTolerance = 5 / this.scale;
                if (Math.abs(distanceToArcCenter - arcRadius) > arcTolerance) return Infinity;
                let angle = Math.atan2(dy, dx) * 180 / Math.PI;
                if (angle < 0) angle += 360;
                const normalizedStart = (360 - endAngle) % 360, normalizedEnd = (360 - startAngle) % 360;
                const isInArcRange = () => {
                    if (normalizedStart < normalizedEnd) return angle >= normalizedStart && angle <= normalizedEnd;
                    else return angle >= normalizedStart || angle <= normalizedEnd;
                };
                if (isInArcRange()) return Math.abs(distanceToArcCenter - arcRadius) - arcTolerance;
                return Infinity;
            case 'LWPOLYLINE':
                const points = entity.geometryDetails?.points;
                if (!points || points.length < 2) return Infinity;
                let minDistance = Infinity;
                for (let i = 0; i < points.length; i++) {
                    const start = points[i], end = points[(i + 1) % points.length];
                    const startX = entity.uiGeom.x + (start.x - entity.uiGeom.x) * (entity.uiGeom.scale || 1);
                    const startY = entity.uiGeom.y + (start.y - entity.uiGeom.y) * (entity.uiGeom.scale || 1);
                    const endX = entity.uiGeom.x + (end.x - entity.uiGeom.x) * (entity.uiGeom.scale || 1);
                    const endY = entity.uiGeom.y + (end.y - entity.uiGeom.y) * (entity.uiGeom.scale || 1);
                    const distance = this.distanceToLineSegment(x, y, startX, startY, endX, endY);
                    minDistance = Math.min(minDistance, distance);
                }
                const polyTolerance = 2 / this.scale;
                return minDistance - polyTolerance;
            case 'LINE':
                const startX = (entity.geometryDetails?.startX || entity.uiGeom.x || 0);
                const startY = (entity.geometryDetails?.startY || entity.uiGeom.y || 0);
                const endX = (entity.geometryDetails?.endX || entity.uiGeom.x || 0);
                const endY = (entity.geometryDetails?.endY || entity.uiGeom.y || 0);
                const scaledStartX = entity.uiGeom.x + (startX - entity.uiGeom.x) * (entity.uiGeom.scale || 1);
                const scaledStartY = entity.uiGeom.y + (startY - entity.uiGeom.y) * (entity.uiGeom.scale || 1);
                const scaledEndX = entity.uiGeom.x + (endX - entity.uiGeom.x) * (entity.uiGeom.scale || 1);
                const scaledEndY = entity.uiGeom.y + (endY - entity.uiGeom.y) * (entity.uiGeom.scale || 1);
                const distance = this.distanceToLineSegment(x, y, scaledStartX, scaledStartY, scaledEndX, scaledEndY);
                const lineTolerance = 2 / this.scale;
                return distance - lineTolerance;
            case 'TEXT': case 'MTEXT':
                const textBounds = this.getEntityBounds(entity);
                if (!textBounds) return Infinity;
                if (x >= textBounds.left && x <= textBounds.right && y >= textBounds.bottom && y <= textBounds.top) return 0;
                return Infinity;
            case 'POINT':
                const pointScale = entity.uiGeom.scale || 1;
                const pointWorldSize = POINT_BASE_SIZE * pointScale;
                const pointDistance = Math.sqrt(Math.pow(x - entity.uiGeom.x, 2) + Math.pow(y - entity.uiGeom.y, 2));
                return pointDistance - pointWorldSize - tolerance;
            default: return Infinity;
        }
    }

    private distanceToLineSegment(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
        const A = x - x1, B = y - y1, C = x2 - x1, D = y2 - y1;
        const dot = A * C + B * D, lenSq = C * C + D * D;
        let param = -1;
        if (lenSq !== 0) param = dot / lenSq;
        let xx, yy;
        if (param < 0) { xx = x1; yy = y1; }
        else if (param > 1) { xx = x2; yy = y2; }
        else { xx = x1 + param * C; yy = y1 + param * D; }
        const dx = x - xx, dy = y - yy;
        return Math.sqrt(dx * dx + dy * dy);
    }
}

// ================= 组件主体 =================

const DxfViewerPage: React.FC = () => {
    const [apiBaseUrl] = useState(getDefaultApiBaseUrl());
    const [fileList, setFileList] = useState<UploadFile<RcFile>[]>([]);
    const [viewerState, setViewerState] = useState<ViewerState>("idle");
    const [previewMeta, setPreviewMeta] = useState<PreviewMeta | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [uiModel, setUiModel] = useState<UiModel | null>(null);
    const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
    const [selectedEntityIds, setSelectedEntityIds] = useState<string[]>([]);
    const [pendingOperations, setPendingOperations] = useState<EditOperation[]>([]);
    const [isEditingText, setIsEditingText] = useState(false);
    const [mousePosition, setMousePosition] = useState<{ x: number, y: number, worldX: number, worldY: number } | null>(null);

    // 选择相关状态
    const [isSelecting, setIsSelecting] = useState(false);
    const [selectionBox, setSelectionBox] = useState<{
        startX: number;
        startY: number;
        endX: number;
        endY: number;
    } | null>(null);
    const [selectionStartPos, setSelectionStartPos] = useState<{ x: number, y: number } | null>(null);

    // 文字编辑状态
    const [textEditModalVisible, setTextEditModalVisible] = useState(false);
    const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
    const [editingTextContent, setEditingTextContent] = useState("");
    const [editingEntityType, setEditingEntityType] = useState<string>("");
    const [editingFontSize, setEditingFontSize] = useState<number>(1);

    // Alt键平移状态
    const [isAltPanning, setIsAltPanning] = useState(false);
    const [altPanStartPos, setAltPanStartPos] = useState<{ x: number, y: number } | null>(null);

    // 历史记录
    const [history, setHistory] = useState<HistoryEntry[]>([]);
    const [historyIndex, setHistoryIndex] = useState<number>(-1);
    const [isUndoRedoEnabled] = useState<boolean>(true);
    const maxHistorySize = 50;

    // 拖动相关状态
    const [isDragging, setIsDragging] = useState(false);
    const [dragStartPos, setDragStartPos] = useState<{ x: number, y: number, screenX: number, screenY: number } | null>(null);
    const [dragEntityId, setDragEntityId] = useState<string | null>(null);
    const [dragEntityIds, setDragEntityIds] = useState<string[]>([]);
    const [dragStartState, setDragStartState] = useState<UiModel | null>(null);
    const [dragStartPositions, setDragStartPositions] = useState<Record<string, { x: number, y: number }>>({});

    // 复制粘贴相关状态
    const [clipboardEntities, setClipboardEntities] = useState<UiModelEntity[]>([]);
    const [pastePosition, setPastePosition] = useState<{ x: number, y: number } | null>(null);
    const [isPasting, setIsPasting] = useState(false);
    const [pastePreviewEntities, setPastePreviewEntities] = useState<UiModelEntity[]>([]);
    const [cutEntities, setCutEntities] = useState<UiModelEntity[]>([]);

    //新建画布
    const [newDrawingModalVisible, setNewDrawingModalVisible] = useState(false);
    const [drawingTemplate, setDrawingTemplate] = useState<DrawingTemplate>({
        name: '未命名绘图',
        size: { width: 10, height: 10 }, // 默认10x10单位
        units: 'mm',
        scale: 1
    });
    const [drawingTemplates] = useState<DrawingTemplate[]>([
        { name: 'A4 (297x210mm)', size: { width: 297, height: 210 }, units: 'mm', scale: 1 },
        { name: 'A3 (420x297mm)', size: { width: 420, height: 297 }, units: 'mm', scale: 1 },
        { name: 'A2 (594x420mm)', size: { width: 594, height: 420 }, units: 'mm', scale: 1 },
        { name: 'A1 (841x594mm)', size: { width: 841, height: 594 }, units: 'mm', scale: 1 },
        { name: 'A0 (1189x841mm)', size: { width: 1189, height: 841 }, units: 'mm', scale: 1 },
        { name: 'Letter (279x216mm)', size: { width: 279, height: 216 }, units: 'mm', scale: 1 },
        { name: 'A4 Landscape (297x210mm)', size: { width: 297, height: 210 }, units: 'mm', scale: 1 },
        { name: 'Custom', size: { width: 10, height: 10 }, units: 'mm', scale: 1 }
    ]);

    // 网格配置
    const [gridConfig, setGridConfig] = useState<GridConfig>({
        enabled: true,
        size: 1,
        color: GRID_COLOR,
        opacity: 0.1,
        snap: true
    });

    const [transformState, setTransformState] = useState<TransformState>({
        mode: 'none',
        startWorldX: 0,
        startWorldY: 0,
        startScale: 1,
        startEntityPositions: {},
        startEntityScales: {},
        pivotWorldX: 0,
        pivotWorldY: 0,
        accumulatedScale: 1
    });

    const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);

    // 右键菜单状态
    const [contextMenu, setContextMenu] = useState<{
        visible: boolean;
        x: number;
        y: number;
        entityId?: string;
    }>({ visible: false, x: 0, y: 0 });

    // 属性面板
    const [propertyDrawerVisible, setPropertyDrawerVisible] = useState(false);
    const [editingProperties, setEditingProperties] = useState<EntityProperties | null>(null);
    const [operationStatus, setOperationStatus] = useState<{
        type: 'move' | 'scale' | 'copy' | 'paste' | 'delete' | 'create' | 'cut' | null;
        message: string;
    }>({ type: null, message: '' });

    // 创建相关状态
    const [creationState, setCreationState] = useState<CreationState>({
        mode: 'none',
        points: [],
        previewEntity: null,
        creatingEntityId: null,
        step: 0,
        options: {}
    });

    const [creationSettings] = useState({
        layer: '0',
        color: ENTITY_COLOR,
        lineWeight: 1,
        lineType: 'solid' as 'solid' | 'dashed' | 'dotted' | 'dash-dot'
    });

    // 工具状态
    const [toolState, setToolState] = useState<ToolState>({
        mode: 'select',
        active: false,
        options: {}
    });

    // 界面状态
    const [leftPanelCollapsed, setLeftPanelCollapsed] = useState(false);
    const [activeTab, setActiveTab] = useState<string>('draw');

    // 添加 Form 实例
    const [form] = useForm();

    // 引用
    const viewerContainerRef = useRef<HTMLDivElement | null>(null);
    const viewerShellRef = useRef<HTMLDivElement | null>(null);
    const uiModelRendererRef = useRef<UiModelRenderer | null>(null);
    const lastClickTimeRef = useRef<number>(0);
    const lastRenderTimeRef = useRef<number>(0);

    // ================= 鼠标位置管理 =================
    const mousePositionRef = useRef<{ x: number, y: number, worldX: number, worldY: number } | null>(null);
    const lastMouseUpdateRef = useRef<number>(0);
    const [mousePositionVersion, setMousePositionVersion] = useState(0);

    // ================= 存储最新状态的ref =================
    const latestStateRef = useRef({
        uiModel,
        selectedEntityIds,
        gridConfig,
        alignmentGuides,
        selectionBox,
        creationState,
        transformState,
        isAltPanning,
        altPanStartPos,
        isSelecting,
        selectionStartPos,
        isDragging,
        dragStartPos,
        dragEntityIds,
        dragStartState,
        dragStartPositions,
        isPasting: false
    });

    // 更新最新状态的useEffect
    useEffect(() => {
        latestStateRef.current = {
            uiModel,
            selectedEntityIds,
            gridConfig,
            alignmentGuides,
            selectionBox,
            creationState,
            transformState,
            isAltPanning,
            altPanStartPos,
            isSelecting,
            selectionStartPos,
            isDragging,
            dragStartPos,
            dragEntityIds,
            dragStartState,
            dragStartPositions,
            isPasting 
        };
    });

    // ================= 初始化渲染器 =================

    useEffect(() => {
        document.body.style.overflow = 'hidden';
        document.documentElement.style.overflow = 'hidden';

        if (!viewerContainerRef.current || uiModelRendererRef.current) {
            return;
        }

        uiModelRendererRef.current = new UiModelRenderer(viewerContainerRef.current);

        return () => {
            if (uiModelRendererRef.current) {
                uiModelRendererRef.current.destroy();
                uiModelRendererRef.current = null;
            }
        };
    }, []);

    // ================= 综合布局变化监听 =================
    useEffect(() => {
        if (!uiModelRendererRef.current) return;

        let resizeTimeout: number;
        
        const handleResize = () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = window.setTimeout(() => {
                if (uiModelRendererRef.current) {
                    uiModelRendererRef.current.resize();
                    
                    if (uiModel) {
                        requestAnimationFrame(() => {
                            uiModelRendererRef.current?.safeRender(
                                uiModel, 
                                selectedEntityIds, 
                                gridConfig.enabled, 
                                alignmentGuides,
                                selectionBox,
                                creationState
                            );
                        });
                    }
                }
            }, 150); // 防抖延迟
        };

        // 监听窗口大小变化
        window.addEventListener('resize', handleResize);
        
        // 监听左侧面板变化
        const leftPanel = document.querySelector('.ant-layout-sider');
        if (leftPanel) {
            const panelObserver = new MutationObserver(handleResize);
            panelObserver.observe(leftPanel, {
                attributes: true,
                attributeFilter: ['class', 'style', 'width']
            });
            
            // 监听属性面板抽屉的打开/关闭
            const propertyDrawer = document.querySelector('.ant-drawer');
            if (propertyDrawer) {
                const drawerObserver = new MutationObserver(handleResize);
                drawerObserver.observe(propertyDrawer, {
                    attributes: true,
                    attributeFilter: ['class', 'style', 'open']
                });
                
                return () => {
                    panelObserver.disconnect();
                    drawerObserver.disconnect();
                    window.removeEventListener('resize', handleResize);
                    clearTimeout(resizeTimeout);
                };
            }
            
            return () => {
                panelObserver.disconnect();
                window.removeEventListener('resize', handleResize);
                clearTimeout(resizeTimeout);
            };
        }
        
        return () => {
            window.removeEventListener('resize', handleResize);
            clearTimeout(resizeTimeout);
        };
    }, [uiModel, selectedEntityIds.length, gridConfig.enabled]);

    // ================= 坐标转换函数 =================

    const getCanvasCoordinates = useCallback((clientX: number, clientY: number) => {
        if (!viewerContainerRef.current) return { x: 0, y: 0 };
        const rect = viewerContainerRef.current.getBoundingClientRect();
        return { x: clientX - rect.left, y: clientY - rect.top };
    }, []);

    const getWorldCoordinates = useCallback((clientX: number, clientY: number) => {
        if (!uiModelRendererRef.current || !viewerContainerRef.current) {
            return { x: 0, y: 0 };
        }
        const canvasCoords = getCanvasCoordinates(clientX, clientY);
        return uiModelRendererRef.current.screenToWorld(canvasCoords.x, canvasCoords.y);
    }, [getCanvasCoordinates]);

    // ================= 历史记录管理 =================

    const addToHistory = useCallback((
        type: HistoryEntry['type'],
        description: string,
        operations?: EditOperation[],
        previousState?: UiModel,
        nextState?: UiModel,
        startState?: UiModel,
        entityIds?: string[],
        startPositions?: Record<string, { x: number, y: number }>,
        startScales?: Record<string, number>,
        transformType?: TransformMode,
        createdEntity?: UiModelEntity,
        createdEntities?: UiModelEntity[],
        deletedEntities?: UiModelEntity[],
        copiedEntities?: UiModelEntity[],
        offset?: { dx: number; dy: number }
    ) => {
        if (!isUndoRedoEnabled) return null;

        const newEntry: HistoryEntry = {
            id: generateId(),
            type,
            description,
            timestamp: Date.now(),
            data: {
                operations,
                previousState,
                nextState,
                startState,
                entityIds,
                startPositions,
                startScales,
                transformType,
                createdEntity,
                createdEntities,
                deletedEntities,
                copiedEntities,
                offset
            }
        };

        setHistory(prev => {
            let newEntries = [...prev, newEntry];
            if (newEntries.length > maxHistorySize) {
                newEntries = newEntries.slice(-maxHistorySize);
            }
            setHistoryIndex(newEntries.length - 1);
            return newEntries;
        });
        return newEntry;
    }, [isUndoRedoEnabled]);

    const handleUndo = useCallback(() => {
        if (historyIndex < 0 || !uiModel) {
            console.log('无法撤销: 历史索引', historyIndex, '或UI模型不存在');
            return;
        }

        const entry = history[historyIndex];
        if (!entry) {
            console.log('无法撤销: 历史记录为空');
            return;
        }

        console.log('撤销操作:', entry.type, '历史索引:', historyIndex, '总历史数:', history.length);

        if (entry.type === 'TRANSFORM' && entry.data.startState) {
            setUiModel(entry.data.startState);
            setPendingOperations(prev => {
                const entityIdsToRemove = entry.data.entityIds || [];
                const operationIdsToRemove = new Set(entry.data.operations?.map((op: EditOperation) => op.opId) || []);
                return prev.filter(op => {
                    if (operationIdsToRemove.has(op.opId)) return false;
                    if (entityIdsToRemove.includes(op.entityId) &&
                        (op.type === "SCALE_ENTITY" ||
                            op.type === "UPDATE_GEOMETRY" ||
                            op.type === "MOVE_ENTITY" ||
                            op.type === "CREATE_ENTITY" ||
                            op.type === "DELETE_ENTITY")) {
                        return false;
                    }
                    return true;
                });
            });
            
            // !!! 关键修复：在状态更新后减少索引 !!!
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            console.log('TRANSFORM 撤销: 新索引', newIndex);
            
            uiModelRendererRef.current?.safeRender(entry.data.startState, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
            message.success(`已撤销: ${entry.description}`);
            return;
        }

        if (entry.type === 'CREATE' && entry.data.createdEntity) {
            const entityIdToRemove = entry.data.createdEntity.entityId;
            
            // 检查是否有更新的 CREATE_ENTITY 操作
            const currentCreateOp = pendingOperations.find(op => 
                op.entityId === entityIdToRemove && op.type === "CREATE_ENTITY"
            );
            
            if (currentCreateOp) {
                // 如果待处理操作中有 CREATE_ENTITY，直接移除它
                setPendingOperations(prev => prev.filter(op => op.entityId !== entityIdToRemove));
            }
            
            setUiModel(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    entities: prev.entities.filter(e => e.entityId !== entityIdToRemove)
                };
            });
            
            setSelectedEntityIds(prev => prev.filter(id => id !== entityIdToRemove));
            if (selectedEntityId === entityIdToRemove) {
                setSelectedEntityId(null);
            }
            
            // !!! 关键修复：在状态更新后减少索引 !!!
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            console.log('CREATE 撤销: 新索引', newIndex);
            
            // 重新渲染
            setTimeout(() => {
                if (uiModelRendererRef.current && uiModel) {
                    const currentModel = {
                        ...uiModel,
                        entities: uiModel.entities.filter(e => e.entityId !== entityIdToRemove)
                    };
                    uiModelRendererRef.current.safeRender(
                        currentModel, 
                        selectedEntityIds.filter(id => id !== entityIdToRemove), 
                        gridConfig.enabled, 
                        alignmentGuides, 
                        selectionBox, 
                        creationState
                    );
                }
            }, 50);
            
            message.success(`已撤销: ${entry.description}`);
            return;
        }
        else if (entry.type === 'DELETE' && entry.data.deletedEntities) {
            const previousState = entry.data.previousState;
            if (previousState) {
                setUiModel(previousState);
                setSelectedEntityIds([]);
                setSelectedEntityId(null);
                
                setPendingOperations(prev => {
                    const deletedEntityIds = entry.data.deletedEntities?.map((e: UiModelEntity) => e.entityId) || [];
                    return prev.filter(op => 
                        !(op.type === "DELETE_ENTITY" && deletedEntityIds.includes(op.entityId))
                    );
                });
                
                // !!! 关键修复：在状态更新后减少索引 !!!
                const newIndex = historyIndex - 1;
                setHistoryIndex(newIndex);
                console.log('DELETE 撤销: 新索引', newIndex);
                
                uiModelRendererRef.current?.safeRender(previousState, [], gridConfig.enabled, alignmentGuides, selectionBox, creationState);
                message.success(`已撤销: ${entry.description}`);
            }
            return;
        }
        else if (entry.type === 'COPY' || entry.type === 'CUT' || entry.type === 'PASTE') {
            if (entry.data.previousState) {
                setUiModel(entry.data.previousState);
                setSelectedEntityIds([]);
                setSelectedEntityId(null);
                
                if (entry.type === 'PASTE' && entry.data.createdEntities) {
                    const pastedEntityIds = entry.data.createdEntities.map((e: UiModelEntity) => e.entityId);
                    setPendingOperations(prev => {
                        return prev.filter(op => 
                            !(op.type === "CREATE_ENTITY" && pastedEntityIds.includes(op.entityId))
                        );
                    });
                }
                
                // !!! 关键修复：在状态更新后减少索引 !!!
                const newIndex = historyIndex - 1;
                setHistoryIndex(newIndex);
                console.log(`${entry.type} 撤销: 新索引`, newIndex);
                
                uiModelRendererRef.current?.safeRender(entry.data.previousState, [], gridConfig.enabled, alignmentGuides, selectionBox, creationState);
                message.success(`已撤销: ${entry.description}`);
            }
            return;
        }
        else if (entry.type === 'OPERATION') {
            // 处理其他操作类型的撤销（如EDIT_TEXT）
            if (entry.data.previousState) {
                setUiModel(entry.data.previousState);
                
                if (entry.data.operations) {
                    setPendingOperations(prev => {
                        const operationIdsToRemove = new Set(entry.data.operations?.map((op: EditOperation) => op.opId) || []);
                        return prev.filter(op => !operationIdsToRemove.has(op.opId));
                    });
                }
                
                // !!! 关键修复：在状态更新后减少索引 !!!
                const newIndex = historyIndex - 1;
                setHistoryIndex(newIndex);
                console.log('OPERATION 撤销: 新索引', newIndex);
                
                uiModelRendererRef.current?.safeRender(entry.data.previousState, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
                message.success(`已撤销: ${entry.description}`);
            }
            return;
        }
        
        // 默认情况：通用撤销逻辑
        if (entry.data.previousState) {
            setUiModel(entry.data.previousState);
            
            if (entry.data.operations) {
                setPendingOperations(prev => {
                    const operationIdsToRemove = new Set(entry.data.operations?.map((op: EditOperation) => op.opId) || []);
                    const entityIdsInOperations = new Set(entry.data.operations?.map((op: EditOperation) => op.entityId) || []);
                    
                    return prev.filter(op => {
                        if (operationIdsToRemove.has(op.opId)) return false;
                        
                        if (entityIdsInOperations.has(op.entityId)) {
                            const sameTypeOp = entry.data.operations?.find((eOp: EditOperation) => 
                                eOp.entityId === op.entityId && eOp.type === op.type
                            );
                            if (sameTypeOp) return false;
                        }
                        
                        return true;
                    });
                });
            }
            
            // !!! 关键修复：在状态更新后减少索引 !!!
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            console.log('通用撤销: 新索引', newIndex);
            
            uiModelRendererRef.current?.safeRender(entry.data.previousState, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
            message.success(`已撤销: ${entry.description}`);
        }
    }, [history, historyIndex, uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState, selectedEntityId, pendingOperations]);

    const clearHistory = useCallback(() => {
        setHistory([]);
        setHistoryIndex(-1);
    }, []);

    // ================= 复制粘贴功能 =================

    // 复制功能
    const handleCopy = useCallback(() => {
        if (selectedEntityIds.length === 0 || !uiModel) {
            message.warning("请先选择要复制的实体");
            return;
        }

        // 获取选中的实体
        const entitiesToCopy = uiModel.entities.filter(e => selectedEntityIds.includes(e.entityId));
        if (entitiesToCopy.length === 0) {
            message.warning("没有找到选中的实体");
            return;
        }

        // 深拷贝实体
        const copiedEntities = entitiesToCopy.map(entity => ({
            ...entity,
            entityId: generateId(), // 生成新的ID
            uiGeom: { ...entity.uiGeom },
            geometryDetails: entity.geometryDetails ? JSON.parse(JSON.stringify(entity.geometryDetails)) : {},
            uiText: entity.uiText ? { ...entity.uiText } : null,
            properties: { ...entity.properties }
        }));

        setClipboardEntities(copiedEntities);
        message.success(`已复制 ${copiedEntities.length} 个实体`);
        setOperationStatus({ type: 'copy', message: `已复制 ${copiedEntities.length} 个实体，点击放置位置粘贴` });

        // 添加到历史记录
        addToHistory('COPY', `复制 ${copiedEntities.length} 个实体`, [], uiModel, uiModel, undefined, selectedEntityIds, undefined, undefined, undefined, undefined, undefined, undefined, copiedEntities);
    }, [uiModel, selectedEntityIds, addToHistory]);

    // 剪切功能
    const handleCut = useCallback(() => {
        if (selectedEntityIds.length === 0 || !uiModel) {
            message.warning("请先选择要剪切的实体");
            return;
        }

        // 获取选中的实体
        const entitiesToCut = uiModel.entities.filter(e => selectedEntityIds.includes(e.entityId));
        if (entitiesToCut.length === 0) {
            message.warning("没有找到选中的实体");
            return;
        }

        // 保存原始状态用于撤销
        const previousState = JSON.parse(JSON.stringify(uiModel));

        // 深拷贝实体到剪贴板
        const cutEntities = entitiesToCut.map(entity => ({
            ...entity,
            entityId: generateId(), // 生成新的ID
            uiGeom: { ...entity.uiGeom },
            geometryDetails: entity.geometryDetails ? JSON.parse(JSON.stringify(entity.geometryDetails)) : {},
            uiText: entity.uiText ? { ...entity.uiText } : null,
            properties: { ...entity.properties }
        }));

        setClipboardEntities(cutEntities);
        setCutEntities(entitiesToCut);

        // 从模型中移除被剪切的实体
        setUiModel(prev => {
            if (!prev) return prev;
            return {
                ...prev,
                entities: prev.entities.filter(entity => !selectedEntityIds.includes(entity.entityId))
            };
        });

        // 清除选择
        setSelectedEntityIds([]);

        message.success(`已剪切 ${cutEntities.length} 个实体`);
        setOperationStatus({ type: 'cut', message: `已剪切 ${cutEntities.length} 个实体，点击放置位置粘贴` });

        // 添加到历史记录
        addToHistory('CUT', `剪切 ${cutEntities.length} 个实体`, [], previousState, {
            ...uiModel,
            entities: uiModel.entities.filter(entity => !selectedEntityIds.includes(entity.entityId))
        }, undefined, selectedEntityIds, undefined, undefined, undefined, undefined, undefined, entitiesToCut, cutEntities);

        // 重新渲染
        if (uiModelRendererRef.current) {
            const newModel = {
                ...uiModel,
                entities: uiModel.entities.filter(entity => !selectedEntityIds.includes(entity.entityId))
            };
            uiModelRendererRef.current.safeRender(newModel, [], gridConfig.enabled, alignmentGuides, selectionBox, creationState);
        }
    }, [uiModel, selectedEntityIds, addToHistory, gridConfig.enabled, alignmentGuides, selectionBox, creationState]);

    // 粘贴功能
    const handlePaste = useCallback((worldX?: number, worldY?: number) => {
        if (clipboardEntities.length === 0) {
            message.warning("剪贴板为空");
            return;
        }

        if (!uiModel) return;

        // 如果没有指定位置，则使用鼠标当前位置或默认位置
        let targetX = worldX;
        let targetY = worldY;

        if (targetX === undefined || targetY === undefined) {
            if (mousePosition) {
                targetX = mousePosition.worldX;
                targetY = mousePosition.worldY;
            } else {
                // 默认位置为画布中心
                const canvasRect = viewerContainerRef.current?.getBoundingClientRect();
                if (canvasRect && uiModelRendererRef.current) {
                    const centerX = canvasRect.width / 2;
                    const centerY = canvasRect.height / 2;
                    const worldCenter = uiModelRendererRef.current.screenToWorld(centerX, centerY);
                    targetX = worldCenter.x;
                    targetY = worldCenter.y;
                } else {
                    targetX = 0;
                    targetY = 0;
                }
            }
        }

        // 计算原始实体的中心点
        let originalMinX = Infinity, originalMinY = Infinity, originalMaxX = -Infinity, originalMaxY = -Infinity;
        clipboardEntities.forEach(entity => {
            const bounds = uiModelRendererRef.current?.getEntityBounds(entity);
            if (bounds) {
                originalMinX = Math.min(originalMinX, bounds.left);
                originalMinY = Math.min(originalMinY, bounds.bottom);
                originalMaxX = Math.max(originalMaxX, bounds.right);
                originalMaxY = Math.max(originalMaxY, bounds.top);
            }
        });

        const originalCenterX = (originalMinX + originalMaxX) / 2;
        const originalCenterY = (originalMinY + originalMaxY) / 2;

        // 计算偏移量
        const offsetX = targetX - originalCenterX;
        const offsetY = targetY - originalCenterY;

        // 保存原始状态用于撤销
        const previousState = JSON.parse(JSON.stringify(uiModel));

        // 创建新的实体列表
        const newEntities: UiModelEntity[] = clipboardEntities.map(entity => {
            const newEntityId = generateId();
            
            // 计算新的位置
            let newUiGeom = { ...entity.uiGeom };
            let newGeometryDetails = entity.geometryDetails ? JSON.parse(JSON.stringify(entity.geometryDetails)) : {};
            let newUiText = entity.uiText ? { ...entity.uiText } : null;
            
            // 根据实体类型调整位置
            switch (entity.type) {
                case 'CIRCLE':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    if (newGeometryDetails.centerX !== undefined) {
                        newGeometryDetails.centerX += offsetX;
                    }
                    if (newGeometryDetails.centerY !== undefined) {
                        newGeometryDetails.centerY += offsetY;
                    }
                    break;
                    
                case 'LINE':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    // 确保所有关键的几何属性都被正确复制和偏移
                    if (newGeometryDetails.startX !== undefined) {
                        newGeometryDetails.startX = entity.geometryDetails.startX + offsetX;
                    } else if (entity.geometryDetails?.startX !== undefined) {
                        newGeometryDetails.startX = entity.geometryDetails.startX + offsetX;
                    } else {
                        // 如果原始实体没有 startX，则根据 uiGeom 和 geometryDetails 计算
                        newGeometryDetails.startX = entity.uiGeom.x + offsetX;
                    }
                    
                    if (newGeometryDetails.startY !== undefined) {
                        newGeometryDetails.startY = entity.geometryDetails.startY + offsetY;
                    } else if (entity.geometryDetails?.startY !== undefined) {
                        newGeometryDetails.startY = entity.geometryDetails.startY + offsetY;
                    } else {
                        newGeometryDetails.startY = entity.uiGeom.y + offsetY;
                    }
                    
                    if (newGeometryDetails.endX !== undefined) {
                        newGeometryDetails.endX = entity.geometryDetails.endX + offsetX;
                    } else if (entity.geometryDetails?.endX !== undefined) {
                        newGeometryDetails.endX = entity.geometryDetails.endX + offsetX;
                    } else {
                        // 如果原始没有 endX，假设直线长度为1个单位
                        newGeometryDetails.endX = entity.uiGeom.x + offsetX + 1;
                    }
                    
                    if (newGeometryDetails.endY !== undefined) {
                        newGeometryDetails.endY = entity.geometryDetails.endY + offsetY;
                    } else if (entity.geometryDetails?.endY !== undefined) {
                        newGeometryDetails.endY = entity.geometryDetails.endY + offsetY;
                    } else {
                        newGeometryDetails.endY = entity.uiGeom.y + offsetY;
                    }
                    break;
                    
                case 'ARC':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    if (newGeometryDetails.centerX !== undefined) {
                        newGeometryDetails.centerX += offsetX;
                    }
                    if (newGeometryDetails.centerY !== undefined) {
                        newGeometryDetails.centerY += offsetY;
                    }
                    break;
                    
                case 'LWPOLYLINE':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    if (newGeometryDetails.points && Array.isArray(newGeometryDetails.points)) {
                        newGeometryDetails.points = newGeometryDetails.points.map((point: any) => ({
                            ...point,
                            x: point.x + offsetX,
                            y: point.y + offsetY
                        }));
                    }
                    break;
                    
                case 'TEXT':
                case 'MTEXT':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    break;
                    
                case 'POINT':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    break;
                    
                default:
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
            }

            return {
                ...entity,
                entityId: newEntityId,
                uiGeom: newUiGeom,
                geometryDetails: newGeometryDetails,
                uiText: newUiText,
                bounds: null // 清除bounds，让渲染器重新计算
            };
        });

        // 更新UI Model
        const newUiModel = {
            ...uiModel,
            entities: [...uiModel.entities, ...newEntities]
        };

        setUiModel(newUiModel);
        
        // 选中新粘贴的实体
        const newEntityIds = newEntities.map(e => e.entityId);
        setSelectedEntityIds(newEntityIds);
        
        // 创建操作记录
        const operations: EditOperation[] = newEntities.map(entity => ({
            opId: generateId(),
            type: "CREATE_ENTITY",
            entityId: entity.entityId,
            payload: { 
                entityData: entity,
                dx: offsetX / CAD_TO_UI_SCALE,
                dy: -offsetY / CAD_TO_UI_SCALE,
                scale: 1
            }
        }));

        // 更新待处理操作
        setPendingOperations(prev => {
            const filteredPrev = prev.filter(op => !(op.type === "CREATE_ENTITY" && newEntityIds.includes(op.entityId)));
            return [...filteredPrev, ...operations];
        });

        // 添加到历史记录
        addToHistory('PASTE', `粘贴 ${newEntities.length} 个实体`, operations, previousState, newUiModel, undefined, newEntityIds, undefined, undefined, undefined, undefined, newEntities, undefined, clipboardEntities, { dx: offsetX, dy: offsetY });

        message.success(`已粘贴 ${newEntities.length} 个实体`);

        // 重新渲染
        if (uiModelRendererRef.current) {
            uiModelRendererRef.current.safeRender(newUiModel, newEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
        }

        // 如果是剪切操作，清空剪贴板
        if (cutEntities.length > 0) {
            setClipboardEntities([]);
            setCutEntities([]);
        }

        // 清除粘贴预览
        setPastePreviewEntities([]);
        setIsPasting(false);
        setPastePosition(null);
        setOperationStatus({ type: null, message: '' });

    }, [uiModel, clipboardEntities, cutEntities, mousePosition, gridConfig.enabled, alignmentGuides, selectionBox, creationState, addToHistory]);

    // 取消粘贴
    const handleCancelPaste = useCallback(() => {
        setPastePreviewEntities([]);
        setIsPasting(false);
        setPastePosition(null);
        setOperationStatus({ type: null, message: '' });
        viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
        message.info("已取消粘贴");
    }, []);

    // 开始粘贴模式
    const startPasteMode = useCallback(() => {
        if (clipboardEntities.length === 0) {
            message.warning("剪贴板为空");
            return;
        }

        setIsPasting(true);
        setOperationStatus({ type: 'paste', message: '点击放置位置粘贴 (按ESC取消)' });
        viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'crosshair');

        // 初始预览位置（鼠标当前位置或画布中心）
        if (mousePosition) {
            updatePastePreview(mousePosition.worldX, mousePosition.worldY);
        } else {
            // 使用画布中心
            const canvasRect = viewerContainerRef.current?.getBoundingClientRect();
            if (canvasRect && uiModelRendererRef.current) {
                const centerX = canvasRect.width / 2;
                const centerY = canvasRect.height / 2;
                const worldCenter = uiModelRendererRef.current.screenToWorld(centerX, centerY);
                updatePastePreview(worldCenter.x, worldCenter.y);
            }
        }
    }, [clipboardEntities, mousePosition]);

    // 更新粘贴预览
    const updatePastePreview = useCallback((worldX: number, worldY: number) => {
        if (!uiModel || clipboardEntities.length === 0) return;

        // 计算原始实体的中心点
        let originalMinX = Infinity, originalMinY = Infinity, originalMaxX = -Infinity, originalMaxY = -Infinity;
        clipboardEntities.forEach(entity => {
            const bounds = uiModelRendererRef.current?.getEntityBounds(entity);
            if (bounds) {
                originalMinX = Math.min(originalMinX, bounds.left);
                originalMinY = Math.min(originalMinY, bounds.bottom);
                originalMaxX = Math.max(originalMaxX, bounds.right);
                originalMaxY = Math.max(originalMaxY, bounds.top);
            }
        });

        const originalCenterX = (originalMinX + originalMaxX) / 2;
        const originalCenterY = (originalMinY + originalMaxY) / 2;

        // 计算偏移量
        const offsetX = worldX - originalCenterX;
        const offsetY = worldY - originalCenterY;

        // 创建预览实体
        const previewEntities = clipboardEntities.map(entity => {
            const newEntityId = `preview_${generateId()}`;
            
            let newUiGeom = { ...entity.uiGeom };
            let newGeometryDetails = entity.geometryDetails ? JSON.parse(JSON.stringify(entity.geometryDetails)) : {};
            let newUiText = entity.uiText ? { ...entity.uiText } : null;
            
            // 根据实体类型调整位置
            switch (entity.type) {
                case 'CIRCLE':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    if (newGeometryDetails.centerX !== undefined) {
                        newGeometryDetails.centerX += offsetX;
                    }
                    if (newGeometryDetails.centerY !== undefined) {
                        newGeometryDetails.centerY += offsetY;
                    }
                    break;
                    
                case 'LINE':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    // 确保所有关键的几何属性都被正确复制和偏移
                    if (newGeometryDetails.startX !== undefined) {
                        newGeometryDetails.startX += offsetX;
                    } else if (entity.geometryDetails?.startX !== undefined) {
                        newGeometryDetails.startX = entity.geometryDetails.startX + offsetX;
                    } else {
                        newGeometryDetails.startX = entity.uiGeom.x + offsetX;
                    }
                    
                    if (newGeometryDetails.startY !== undefined) {
                        newGeometryDetails.startY += offsetY;
                    } else if (entity.geometryDetails?.startY !== undefined) {
                        newGeometryDetails.startY = entity.geometryDetails.startY + offsetY;
                    } else {
                        newGeometryDetails.startY = entity.uiGeom.y + offsetY;
                    }
                    
                    if (newGeometryDetails.endX !== undefined) {
                        newGeometryDetails.endX += offsetX;
                    } else if (entity.geometryDetails?.endX !== undefined) {
                        newGeometryDetails.endX = entity.geometryDetails.endX + offsetX;
                    } else {
                        newGeometryDetails.endX = entity.uiGeom.x + offsetX + 1;
                    }
                    
                    if (newGeometryDetails.endY !== undefined) {
                        newGeometryDetails.endY += offsetY;
                    } else if (entity.geometryDetails?.endY !== undefined) {
                        newGeometryDetails.endY = entity.geometryDetails.endY + offsetY;
                    } else {
                        newGeometryDetails.endY = entity.uiGeom.y + offsetY;
                    }
                    break;
                    
                case 'ARC':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    if (newGeometryDetails.centerX !== undefined) {
                        newGeometryDetails.centerX += offsetX;
                    }
                    if (newGeometryDetails.centerY !== undefined) {
                        newGeometryDetails.centerY += offsetY;
                    }
                    break;
                    
                case 'LWPOLYLINE':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    if (newGeometryDetails.points && Array.isArray(newGeometryDetails.points)) {
                        newGeometryDetails.points = newGeometryDetails.points.map((point: any) => ({
                            ...point,
                            x: point.x + offsetX,
                            y: point.y + offsetY
                        }));
                    }
                    break;
                    
                case 'TEXT':
                case 'MTEXT':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    break;
                    
                case 'POINT':
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
                    break;
                    
                default:
                    newUiGeom = {
                        ...newUiGeom,
                        x: entity.uiGeom.x + offsetX,
                        y: entity.uiGeom.y + offsetY
                    };
            }

            return {
                ...entity,
                entityId: newEntityId,
                uiGeom: newUiGeom,
                geometryDetails: newGeometryDetails,
                uiText: newUiText,
                bounds: null,
                properties: {
                    ...entity.properties,
                    color: PREVIEW_COLOR,
                    opacity: 0.7
                }
            };
        });

        setPastePreviewEntities(previewEntities);
        setPastePosition({ x: worldX, y: worldY });

        // 实时渲染预览
        if (uiModelRendererRef.current) {
            uiModelRendererRef.current.safeRender(
                uiModel, 
                selectedEntityIds, 
                gridConfig.enabled, 
                alignmentGuides, 
                selectionBox, 
                {
                    ...creationState,
                    previewEntity: null,
                    points: []
                }
            );

            // 手动绘制预览实体
            uiModelRendererRef.current.safeRender(
                uiModel, 
                selectedEntityIds, 
                gridConfig.enabled, 
                alignmentGuides, 
                selectionBox, 
                {
                    mode: 'none',
                    points: [],
                    previewEntity: null,
                    creatingEntityId: null,
                    step: 0,
                    options: {}
                }
            );
        }
    }, [uiModel, clipboardEntities, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState]);

    // ================= 工具函数 =================

    const handleToolSelect = useCallback((tool: ToolMode) => {
        setToolState({
            mode: tool,
            active: true,
            options: {}
        });

        if (tool === 'rotate' || tool === 'trim' || tool === 'extend' ||
            tool === 'offset' || tool === 'mirror' || tool === 'stretch' ||
            tool === 'array') {
            showFeaturePending(`${tool}工具`);
        }
    }, []);

    const getEntityTypeName = useCallback((mode: CreationMode): string => {
        switch (mode) {
            case 'line': return '直线';
            case 'circle': return '圆';
            case 'arc': return '圆弧';
            case 'point': return '点';
            case 'polyline': return '多段线';
            case 'text': return '文字';
            default: return '图元';
        }
    }, []);

    // ================= 右键菜单处理函数 =================
    const handleContextMenu = useCallback((event: React.MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        
        if (!uiModelRendererRef.current || !uiModel) return;
        
        const { x, y } = getCanvasCoordinates(event.clientX, event.clientY);
        const clickedEntityId = uiModelRendererRef.current.getEntityAtPoint(x, y, uiModel);
        
        // 如果点击在实体上，选中该实体
        if (clickedEntityId) {
            if (!selectedEntityIds.includes(clickedEntityId)) {
                setSelectedEntityIds([clickedEntityId]);
            }
        }
        
        setContextMenu({
            visible: true,
            x: event.clientX,
            y: event.clientY,
            entityId: clickedEntityId || undefined
        });
    }, [uiModel, selectedEntityIds, getCanvasCoordinates]);

    const handleDeleteSelected = useCallback(() => {
        if (selectedEntityIds.length === 0 || !uiModel) return;
    
        const previousState = JSON.parse(JSON.stringify(uiModel));
        const deletedEntities = uiModel.entities.filter(entity => selectedEntityIds.includes(entity.entityId));
        
        // 创建删除操作
        const deleteOperations: EditOperation[] = selectedEntityIds.map(entityId => ({
            opId: generateId(),
            type: "DELETE_ENTITY",  // 使用新的操作类型
            entityId: entityId,
            payload: {
                // 可以保存被删除实体的完整信息，以便撤销时恢复
                deletedEntityData: uiModel.entities.find(e => e.entityId === entityId)
            }
        }));
        
        // 更新UI Model
        const newUiModel = {
            ...uiModel,
            entities: uiModel.entities.filter(entity => !selectedEntityIds.includes(entity.entityId))
        };
        
        setUiModel(newUiModel);
        
        // 更新待处理操作
        setPendingOperations(prev => {
            // 移除与被删除实体相关的其他操作
            const filteredPrev = prev.filter(op => 
                !selectedEntityIds.includes(op.entityId) || 
                (op.type === "CREATE_ENTITY" && selectedEntityIds.includes(op.entityId))
            );
            // 添加删除操作
            return [...filteredPrev, ...deleteOperations];
        });
        
        // 添加历史记录
        addToHistory('DELETE', `删除 ${selectedEntityIds.length} 个实体`, deleteOperations, previousState, newUiModel, undefined, selectedEntityIds, undefined, undefined, undefined, undefined, undefined, deletedEntities);
        
        // 清除选择
        setSelectedEntityIds([]);
        setSelectedEntityId(null);
        
        message.success(`删除了 ${selectedEntityIds.length} 个实体`);
        
        // 重新渲染
        if (uiModelRendererRef.current) {
            uiModelRendererRef.current.safeRender(newUiModel, [], gridConfig.enabled, alignmentGuides, selectionBox, creationState);
        }
    }, [uiModel, selectedEntityIds, addToHistory, gridConfig.enabled, alignmentGuides, selectionBox, creationState]);

    const handleContextMenuAction = useCallback((action: string) => {
        // 停止所有可能的冒泡
        if (typeof window !== 'undefined') {
            const event = window.event as MouseEvent;
            if (event) {
                event.stopPropagation();
                event.preventDefault();
            }
        }
        switch (action) {
            case 'properties':
                // 确保只打开一次
                if (!propertyDrawerVisible) {
                    setPropertyDrawerVisible(true);
                }
                break;
            case 'copy':
                handleCopy();
                break;
            case 'paste':
                startPasteMode();
                break;
            case 'cut':
                handleCut();
                break;
            case 'delete':
                handleDeleteSelected(); // 这里可以安全调用了
                break;
            case 'layer':
                showFeaturePending('图层管理');
                break;
            case 'block':
                showFeaturePending('块编辑');
                break;
        }
        setContextMenu({ visible: false, x: 0, y: 0 });
    }, [propertyDrawerVisible, handleCopy, startPasteMode, handleCut, handleDeleteSelected]);

    const closeContextMenu = useCallback(() => {
        setContextMenu({ visible: false, x: 0, y: 0 });
    }, []);

    // ================= 对齐检测 =================
    const detectAlignmentGuides = useCallback((entities: UiModelEntity[], movingIds: string[]) => {
        if (!entities.length || !movingIds.length) return [];
        const guides: AlignmentGuide[] = [];
        const SNAP_THRESHOLD = ALIGNMENT_SNAP_DISTANCE / (uiModelRendererRef.current?.getScale() || 1);
        const allPoints: Array<{ x: number, y: number, type: 'left' | 'right' | 'top' | 'bottom' | 'center' }> = [];

        entities.forEach(entity => {
            const bounds = uiModelRendererRef.current?.getEntityBounds(entity);
            if (!bounds) return;
            allPoints.push(
                { x: bounds.left, y: bounds.top, type: 'top' },
                { x: bounds.right, y: bounds.top, type: 'top' },
                { x: bounds.left, y: bounds.bottom, type: 'bottom' },
                { x: bounds.right, y: bounds.bottom, type: 'bottom' },
                { x: bounds.left, y: (bounds.top + bounds.bottom) / 2, type: 'center' },
                { x: bounds.right, y: (bounds.top + bounds.bottom) / 2, type: 'center' },
                { x: (bounds.left + bounds.right) / 2, y: bounds.top, type: 'center' },
                { x: (bounds.left + bounds.right) / 2, y: bounds.bottom, type: 'center' }
            );
        });

        const horizontalGroups = new Map<number, string[]>();
        allPoints.forEach(point => {
            const roundedY = Math.round(point.y / SNAP_THRESHOLD) * SNAP_THRESHOLD;
            if (!horizontalGroups.has(roundedY)) horizontalGroups.set(roundedY, []);
            horizontalGroups.get(roundedY)!.push(point.type);
        });
        horizontalGroups.forEach((types, y) => {
            if (types.length >= 2) {
                guides.push({ type: 'horizontal', position: y, entityIds: movingIds, snapDistance: SNAP_THRESHOLD });
            }
        });

        const verticalGroups = new Map<number, string[]>();
        allPoints.forEach(point => {
            const roundedX = Math.round(point.x / SNAP_THRESHOLD) * SNAP_THRESHOLD;
            if (!verticalGroups.has(roundedX)) verticalGroups.set(roundedX, []);
            verticalGroups.get(roundedX)!.push(point.type);
        });
        verticalGroups.forEach((types, x) => {
            if (types.length >= 2) {
                guides.push({ type: 'vertical', position: x, entityIds: movingIds, snapDistance: SNAP_THRESHOLD });
            }
        });

        return guides;
    }, []);

    // ================= 创建新图元函数 =================
    const startCreatingEntity = useCallback((mode: CreationMode) => {
        setSelectedEntityIds([]);
        setSelectedEntityId(null);
        
        if (mode === 'text') {
            const defaultText = createEntity('TEXT', { 
                content: '请输入文字',
                fontSize: 1,
                x: 0,
                y: 0
            });
            
            setCreationState({ 
                mode, 
                points: [], 
                previewEntity: defaultText, 
                creatingEntityId: defaultText.entityId,
                step: 0, 
                options: { 
                    isPlacing: true,
                    fontSize: 1, 
                    content: '请输入文字'
                } 
            });
            
            setOperationStatus({ 
                type: 'create', 
                message: '正在创建文字：请点击放置文字位置 (按ESC取消)' 
            });
            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'crosshair');
            message.info('开始创建文字，点击放置文字位置');
            return;
        }
        else if (mode === 'arc') {
            const currentScale = uiModelRendererRef.current?.getScale() || 1;
            
            let defaultRadius = 2; // 基本半径
            if (currentScale > 10) {
                defaultRadius = 0.5; // 放大视图时，半径更小
            } else if (currentScale < 0.5) {
                defaultRadius = 5; // 缩小视图时，半径更大
            }
            
            const defaultArc = createEntity('ARC', { 
                centerX: 0,  // 临时位置，会在点击时确定
                centerY: 0,
                radius: defaultRadius,   // 使用动态计算的默认半径
                startAngle: 0,    // 起始角度
                endAngle: 90      // 结束角度
            });
            
            setCreationState({ 
                mode, 
                points: [], 
                previewEntity: defaultArc, 
                creatingEntityId: defaultArc.entityId,
                step: 0, 
                options: { 
                    isPlacing: true
                } 
            });
            
            setOperationStatus({ 
                type: 'create', 
                message: '正在创建圆弧：请点击放置圆弧中心 (按ESC取消)' 
            });
        } else {
            // 设置创建模式
            setCreationState({
                mode,
                points: [],
                previewEntity: null,
                creatingEntityId: null,
                step: 0,
                options: {}
            });
            
            setOperationStatus({
                type: 'create',
                message: `正在创建${getEntityTypeName(mode)}，点击绘图区域开始绘制 (按ESC取消)`
            });
        }
        
        viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'crosshair');
        message.info(`开始创建${getEntityTypeName(mode)}，点击绘图区域开始绘制`);
    }, [getEntityTypeName]);

    const cancelCreation = useCallback(() => {
        setCreationState({ mode: 'none', points: [], previewEntity: null, creatingEntityId: null, step: 0, options: {} });
        setOperationStatus({ type: null, message: '' });
        viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
        message.info('已取消创建');
    }, []);

    const createEntity = useCallback((type: string, data: any): UiModelEntity => {
        const entityId = generateId();
        let bounds = null;
        let uiGeom = { x: 0, y: 0, scale: 1 };
        let geometryDetails = data; 
        let uiText = null;

        switch (type) {
            case 'LINE':
                const { startX, startY, endX, endY } = data;
                uiGeom = { x: (startX + endX) / 2, y: (startY + endY) / 2, scale: 1 };
                bounds = {
                    left: Math.min(startX, endX),
                    right: Math.max(startX, endX),
                    bottom: Math.min(startY, endY),
                    top: Math.max(startY, endY)
                };
                break;
            case 'CIRCLE':
                const { centerX, centerY, radius } = data;
                uiGeom = { x: centerX, y: centerY, scale: 1 };
                bounds = {
                    left: centerX - radius,
                    right: centerX + radius,
                    bottom: centerY - radius,
                    top: centerY + radius
                };
                break;
            case 'ARC':
                const { ARCcenterX, ARCcenterY, ARCradius, startAngle, endAngle } = data;
                uiGeom = { x: ARCcenterX, y: ARCcenterY, scale: 1 };
                
                // 确保角度在合理范围内
                const normalizedStart = ((startAngle || 0) % 360 + 360) % 360;
                const normalizedEnd = ((endAngle || 90) % 360 + 360) % 360;
                
                geometryDetails = { 
                    ARCcenterX, 
                    ARCcenterY, 
                    ARCradius: ARCradius || 5, 
                    startAngle: normalizedStart, 
                    endAngle: normalizedEnd 
                };
                break;
            case 'POINT':
                uiGeom = { x: data.x, y: data.y, scale: 1 };
                break;
            case 'LWPOLYLINE':
                const points = data.points;
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                points.forEach((point: any) => {
                    minX = Math.min(minX, point.x);
                    minY = Math.min(minY, point.y);
                    maxX = Math.max(maxX, point.x);
                    maxY = Math.max(maxY, point.y);
                });
                uiGeom = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, scale: 1 };
                break;

            case 'TEXT':
            case 'MTEXT':
                uiGeom = { 
                    x: data.x || 0, 
                    y: data.y || 0, 
                    scale: 1 
                };
                uiText = {
                    content: data.content || '请输入文字',
                    fontSize: data.fontSize || 1
                };
                geometryDetails = {
                    ...data,
                    positionX: data.x || 0,
                    positionY: data.y || 0
                };
                
                // 计算文字边界（渲染时会重新计算，这里只是占位）
                if (uiModelRendererRef.current) {
                    const mockEntity: UiModelEntity = {
                        entityId,
                        type,
                        layer: creationSettings.layer,
                        visible: true,
                        uiGeom,
                        uiText,
                        geometryDetails,
                        bounds: null,
                        properties: {}
                    };
                    bounds = uiModelRendererRef.current.getEntityBounds(mockEntity);
                }
                break;
        }

        return {
            entityId,
            type,
            layer: creationSettings.layer,
            visible: true,
            uiGeom,
            uiText,
            geometryDetails: data,
            bounds,
            properties: {
                layer: creationSettings.layer,
                color: creationSettings.color,
                lineWeight: creationSettings.lineWeight,
                lineType: creationSettings.lineType,
                visible: true,
                locked: false,
                opacity: 1
            }
        };
    }, [creationSettings]);

    const finishCreation = useCallback((entity: UiModelEntity) => {
        if (!uiModel) return;
        const previousState = JSON.parse(JSON.stringify(uiModel));

        setUiModel(prev => prev ? { ...prev, entities: [...prev.entities, entity] } : prev);
        setSelectedEntityIds([entity.entityId]);
        setSelectedEntityId(entity.entityId);

        const operation: EditOperation = {
            opId: generateId(),
            type: "CREATE_ENTITY",
            entityId: entity.entityId,
            payload: { entityData: entity, dx: 0, dy: 0, scale: 1 }
        };

        setPendingOperations(prev => {
            const filteredPrev = prev.filter(op => !(op.entityId === entity.entityId));
            return [...filteredPrev, operation];
        });

        setHistory(prev => {
            if (historyIndex < prev.length - 1) {
                const newHistory = prev.slice(0, historyIndex + 1);
                return newHistory;
            }
            return prev;
        });

        addToHistory('CREATE', `创建 ${getEntityTypeName(creationState.mode)}`, [operation], previousState, { ...uiModel, entities: [...uiModel.entities, entity] }, undefined, undefined, undefined, undefined, undefined, entity);
        setCreationState({ mode: 'none', points: [], previewEntity: null, creatingEntityId: null, step: 0, options: {} });
        setOperationStatus({ type: null, message: '' });
        viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
        message.success(`${getEntityTypeName(creationState.mode)}创建成功`);
    }, [uiModel, creationState.mode, getEntityTypeName, addToHistory]);

    const handleSelectEntity = useCallback((entityId: string | null) => {
        setSelectedEntityId(entityId);
    }, []);

    const handleDoubleClickText = useCallback((entity: UiModelEntity) => {
        if (!entity.uiText) return;
        setEditingEntityId(entity.entityId);
        setEditingTextContent(entity.uiText.content);
        setEditingEntityType(entity.type);
        setEditingFontSize(entity.uiText.fontSize || 1);
        setTextEditModalVisible(true);
        setSelectedEntityIds([entity.entityId]);
    setSelectedEntityId(entity.entityId);
        form.setFieldsValue({ textContent: entity.uiText.content, fontSize: entity.uiText.fontSize || 1 });
        message.info("正在编辑文字");
    }, [form]);

    const handleCreateClick = useCallback((worldX: number, worldY: number) => {
        const { mode, points, step, previewEntity, options } = creationState;

        switch (mode) {
            case 'arc':
                if (options.isPlacing && previewEntity) {
                    // 放置圆弧到点击位置
                    const placedArc = {
                        ...previewEntity,
                        uiGeom: {
                            ...previewEntity.uiGeom,
                            x: worldX,
                            y: worldY
                        },
                        geometryDetails: {
                            ...previewEntity.geometryDetails,
                            centerX: worldX,
                            centerY: worldY
                        }
                    };
                    
                    // 完成创建，直接添加到模型
                    const newUiModel = uiModel ? {
                        ...uiModel,
                        entities: [...uiModel.entities, placedArc]
                    } : {
                        docId: `temp_${Date.now()}`,
                        version: 1,
                        entities: [placedArc]
                    };
                    
                    setUiModel(newUiModel);
                    setSelectedEntityIds([placedArc.entityId]);
                    setSelectedEntityId(placedArc.entityId);
                    
                    // 添加历史记录
                    addToHistory('CREATE', `创建圆弧`, [], uiModel || undefined, newUiModel, undefined, undefined, undefined, undefined, undefined, placedArc);
                    
                    // 设置操作
                    const operation: EditOperation = {
                        opId: generateId(),
                        type: "CREATE_ENTITY",
                        entityId: placedArc.entityId,
                        payload: { 
                            entityData: placedArc, 
                            dx: 0, 
                            dy: 0, 
                            scale: 1 
                        }
                    };
                    
                    setPendingOperations(prev => {
                        const filteredPrev = prev.filter(op => !(op.entityId === placedArc.entityId));
                        return [...filteredPrev, operation];
                    });
                    
                    // 结束创建模式
                    setCreationState({ 
                        mode: 'none', 
                        points: [], 
                        previewEntity: null, 
                        creatingEntityId: null, 
                        step: 0, 
                        options: {} 
                    });
                    
                    setOperationStatus({ type: null, message: '' });
                    viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
                    message.success(`圆弧创建成功，现在可以通过控制点调整形状`);
                    
                    // 立即渲染
                    if (uiModelRendererRef.current) {
                        uiModelRendererRef.current.safeRender(
                            newUiModel, 
                            [placedArc.entityId], 
                            gridConfig.enabled, 
                            alignmentGuides, 
                            selectionBox, 
                            null
                        );
                    }
                }
                break;
                
            case 'line':
                if (points.length === 0) {
                    setCreationState(prev => ({ 
                        ...prev, 
                        points: [{ x: worldX, y: worldY }], 
                        step: 1 
                    }));
                    setOperationStatus({ 
                        type: 'create', 
                        message: '直线：已选择起点，请点击选择终点 (按ESC取消)' 
                    });
                } else if (points.length === 1) {
                    const lineEntity = createEntity('LINE', { 
                        startX: points[0].x, 
                        startY: points[0].y, 
                        endX: worldX, 
                        endY: worldY 
                    });
                    finishCreation(lineEntity);
                }
                break;
                
            case 'circle':
                if (points.length === 0) {
                    setCreationState(prev => ({ 
                        ...prev, 
                        points: [{ x: worldX, y: worldY }], 
                        step: 1 
                    }));
                    setOperationStatus({ 
                        type: 'create', 
                        message: '圆：已选择圆心，请点击选择半径 (按ESC取消)' 
                    });
                } else if (points.length === 1) {
                    const dx = worldX - points[0].x;
                    const dy = worldY - points[0].y;
                    const radius = Math.sqrt(dx * dx + dy * dy);
                    const circleEntity = createEntity('CIRCLE', { 
                        centerX: points[0].x, 
                        centerY: points[0].y, 
                        radius 
                    });
                    finishCreation(circleEntity);
                }
                break;
                
            case 'point':
                const pointEntity = createEntity('POINT', { 
                    x: worldX, 
                    y: worldY 
                });
                finishCreation(pointEntity);
                break;
                
            case 'polyline':
                if (points.length === 0) {
                    setCreationState(prev => ({ 
                        ...prev, 
                        points: [{ x: worldX, y: worldY }], 
                        step: 1 
                    }));
                    setOperationStatus({ 
                        type: 'create', 
                        message: '多段线：已选择起点，请继续点击添加点 (右键或按Enter结束，按ESC取消)' 
                    });
                } else {
                    setCreationState(prev => ({ 
                        ...prev, 
                        points: [...prev.points, { x: worldX, y: worldY }] 
                    }));
                    setOperationStatus({ 
                        type: 'create', 
                        message: `多段线：已添加${points.length + 1}个点，继续点击添加或右键/Enter结束 (按ESC取消)` 
                    });
                }
                break;
            
            case 'text':
                if (options.isPlacing && previewEntity) {
                    // 放置文字到点击位置
                    const placedText = {
                        ...previewEntity,
                        uiGeom: {
                            ...previewEntity.uiGeom,
                            x: worldX,
                            y: worldY
                        },
                        geometryDetails: {
                            ...previewEntity.geometryDetails,
                            x: worldX,
                            y: worldY
                        }
                    };
                    
                    // 完成创建，直接添加到模型
                    const newUiModel = uiModel ? {
                        ...uiModel,
                        entities: [...uiModel.entities, placedText]
                    } : {
                        docId: `temp_${Date.now()}`,
                        version: 1,
                        entities: [placedText]
                    };
                    
                    setUiModel(newUiModel);
                    setSelectedEntityIds([placedText.entityId]);
                    setSelectedEntityId(placedText.entityId);
                    
                    // 添加历史记录
                    addToHistory('CREATE', `创建文字`, [], uiModel || undefined, newUiModel, undefined, undefined, undefined, undefined, undefined, placedText);
                    
                    // 设置操作
                    const operation: EditOperation = {
                        opId: generateId(),
                        type: "CREATE_ENTITY",
                        entityId: placedText.entityId,
                        payload: { 
                            entityData: placedText, 
                            dx: 0, 
                            dy: 0, 
                            scale: 1 
                        }
                    };
                    
                    setPendingOperations(prev => {
                        const filteredPrev = prev.filter(op => !(op.entityId === placedText.entityId));
                        return [...filteredPrev, operation];
                    });
                    
                    // 结束创建模式
                    setCreationState({ 
                        mode: 'none', 
                        points: [], 
                        previewEntity: null, 
                        creatingEntityId: null, 
                        step: 0, 
                        options: {} 
                    });
                    
                    setOperationStatus({ type: null, message: '' });
                    viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
                    
                    // !!! 关键修复：立即打开编辑对话框 !!!
                    setTimeout(() => {
                        // 直接打开编辑对话框，不需要通过双击事件
                        setEditingEntityId(placedText.entityId);
                        setEditingTextContent(placedText.uiText?.content || "请输入文字");
                        setEditingEntityType(placedText.type);
                        setEditingFontSize(placedText.uiText?.fontSize || 1);
                        setTextEditModalVisible(true);
                        
                        // 设置表单值
                        form.setFieldsValue({ 
                            textContent: placedText.uiText?.content || "请输入文字", 
                            fontSize: placedText.uiText?.fontSize || 1 
                        });
                        
                        message.info("正在编辑新创建的文字");
                    }, 100);
                    
                    // 立即渲染
                    if (uiModelRendererRef.current) {
                        uiModelRendererRef.current.safeRender(
                            newUiModel, 
                            [placedText.entityId], 
                            gridConfig.enabled, 
                            alignmentGuides, 
                            selectionBox, 
                            null
                        );
                    }
                }
                break;
        }
    }, [creationState, uiModel, addToHistory, gridConfig.enabled, alignmentGuides, selectionBox, createEntity, finishCreation, handleDoubleClickText]);

    const handleCreateMouseMove = useCallback((worldX: number, worldY: number) => {
        const { mode, points, previewEntity, options } = creationState;
    
        if (mode === 'arc' && options.isPlacing && previewEntity) {
            // 在移动鼠标时实时更新圆弧的预览位置
            const updatedPreview = {
                ...previewEntity,
                uiGeom: {
                    ...previewEntity.uiGeom,
                    x: worldX,
                    y: worldY
                },
                geometryDetails: {
                    ...previewEntity.geometryDetails,
                    centerX: worldX,
                    centerY: worldY
                }
            };
            
            setCreationState(prev => ({ 
                ...prev, 
                previewEntity: updatedPreview 
            }));
            
            // 实时渲染预览
            if (uiModelRendererRef.current && uiModel) {
                uiModelRendererRef.current.safeRender(
                    uiModel, 
                    [], 
                    gridConfig.enabled, 
                    alignmentGuides, 
                    selectionBox, 
                    { 
                        ...creationState, 
                        previewEntity: updatedPreview 
                    }
                );
            }
            return;
        }

        if (mode === 'text' && options.isPlacing && previewEntity) {
            // 在移动鼠标时实时更新文字的预览位置
            const updatedPreview = {
                ...previewEntity,
                uiGeom: {
                    ...previewEntity.uiGeom,
                    x: worldX,
                    y: worldY
                }
            };
            
            setCreationState(prev => ({ 
                ...prev, 
                previewEntity: updatedPreview 
            }));
            
            // 实时渲染预览
            if (uiModelRendererRef.current && uiModel) {
                uiModelRendererRef.current.safeRender(
                    uiModel, 
                    [], 
                    gridConfig.enabled, 
                    alignmentGuides, 
                    selectionBox, 
                    { 
                        ...creationState, 
                        previewEntity: updatedPreview 
                    }
                );
            }
            return;
        }
        
        // 其他模式的预览逻辑保持不变
        let newPreviewEntity: UiModelEntity | null = null;

        switch (mode) {
            case 'line':
                if (points.length === 1) {
                    newPreviewEntity = createEntity('LINE', { 
                        startX: points[0].x, 
                        startY: points[0].y, 
                        endX: worldX, 
                        endY: worldY 
                    });
                }
                break;
                
            case 'circle':
                if (points.length === 1) {
                    const dx = worldX - points[0].x;
                    const dy = worldY - points[0].y;
                    const radius = Math.sqrt(dx * dx + dy * dy);
                    newPreviewEntity = createEntity('CIRCLE', { 
                        centerX: points[0].x, 
                        centerY: points[0].y, 
                        radius 
                    });
                }
                break;
                
            case 'arc':
                // 非放置模式的 ARC 预览（如果需要的话）
                break;
                
            case 'polyline':
                if (points.length > 0) {
                    newPreviewEntity = createEntity('LWPOLYLINE', { 
                        points: [...points, { x: worldX, y: worldY }], 
                        isClosed: false 
                    });
                }
                break;
        }

        if (newPreviewEntity !== null) {
            setCreationState(prev => ({ 
                ...prev, 
                previewEntity: newPreviewEntity 
            }));
        }
    }, [creationState, uiModel, gridConfig.enabled, alignmentGuides, selectionBox, createEntity]);

    const finishPolyline = useCallback((closed: boolean = false) => {
        const { points } = creationState;
        if (points.length < 2) {
            message.warning('多段线至少需要2个点');
            return;
        }
        const polylineEntity = createEntity('LWPOLYLINE', { points, isClosed: closed });
        finishCreation(polylineEntity);
    }, [creationState, createEntity, finishCreation]);

    // ================= 核心操作函数 =================
    const handleTransformStart = useCallback((controlPoint: ControlPoint) => {
        if (!uiModel || !selectedEntityIds.length) return;

        if (selectedEntityIds.length === 1) {
            const entity = uiModel.entities.find(e => e.entityId === selectedEntityIds[0]);
            if (entity && entity.type === 'POINT') return;
            if (entity && entity.type === 'LINE' && (controlPoint.type === 'line-start' || controlPoint.type === 'line-end')) {
                const previousState = JSON.parse(JSON.stringify(uiModel));
                const points = uiModelRendererRef.current?.getLineActualPoints(entity);
                if (!points) return;

                const startEntityPositions: Record<string, { x: number, y: number }> = {};
                const startEntityScales: Record<string, number> = {};

                if (controlPoint.type === 'line-start') {
                    startEntityPositions[entity.entityId] = { x: points.start.x, y: points.start.y };
                } else if (controlPoint.type === 'line-end') {
                    startEntityPositions[entity.entityId] = { x: points.end.x, y: points.end.y };
                }
                startEntityScales[entity.entityId] = entity.uiGeom.scale || 1;

                setOperationStatus({ type: 'move', message: `调整直线${controlPoint.type === 'line-start' ? '起点' : '终点'}...` });
                viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'move');
                setIsDragging(true);

                setTransformState({
                    mode: 'move',
                    controlPointType: controlPoint.type,
                    startWorldX: controlPoint.worldX,
                    startWorldY: controlPoint.worldY,
                    startScale: 1,
                    startEntityPositions,
                    startEntityScales,
                    pivotWorldX: controlPoint.worldX,
                    pivotWorldY: controlPoint.worldY,
                    accumulatedScale: 1
                });

                addToHistory('TRANSFORM', `调整直线${controlPoint.type === 'line-start' ? '起点' : '终点'}`, [], previousState, undefined, previousState, selectedEntityIds, startEntityPositions, startEntityScales, 'move');
                return;
            }
        }

        const previousState = JSON.parse(JSON.stringify(uiModel));
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

        selectedEntityIds.forEach(entityId => {
            const entity = uiModel.entities.find(e => e.entityId === entityId);
            if(!entity) return;
            const bounds = uiModelRendererRef.current?.getEntityBounds(entity);
            if (bounds) {
                minX = Math.min(minX, bounds.left);
                minY = Math.min(minY, bounds.bottom);
                maxX = Math.max(maxX, bounds.right);
                maxY = Math.max(maxY, bounds.top);
            }
        });

        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const startEntityPositions: Record<string, { x: number, y: number }> = {};
        const startEntityScales: Record<string, number> = {};

        selectedEntityIds.forEach(entityId => {
            const entity = uiModel.entities.find(e => e.entityId === entityId);
            if (entity) {
                startEntityPositions[entityId] = { x: entity.uiGeom.x, y: entity.uiGeom.y };
                startEntityScales[entityId] = entity.uiGeom.scale || 1;
            }
        });

        const startDistance = Math.sqrt(Math.pow(controlPoint.worldX - centerX, 2) + Math.pow(controlPoint.worldY - centerY, 2));
        setOperationStatus({ type: 'scale', message: '缩放中... (松开鼠标完成操作)' });
        viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'nwse-resize');

        setTransformState({
            mode: 'scale',
            controlPointType: controlPoint.type,
            startWorldX: controlPoint.worldX,
            startWorldY: controlPoint.worldY,
            startScale: Math.max(0.01, startDistance || 1),
            startEntityPositions,
            startEntityScales,
            pivotWorldX: centerX,
            pivotWorldY: centerY,
            accumulatedScale: 1
        });

        addToHistory('TRANSFORM', `开始缩放 ${selectedEntityIds.length} 个实体`, [], previousState, undefined, previousState, selectedEntityIds, startEntityPositions, startEntityScales, 'scale');
    }, [uiModel, selectedEntityIds, addToHistory]);

    const handleLineScale = useCallback((controlPointType: ControlPointType, currentWorldX: number, currentWorldY: number): number | undefined => {
        if (!uiModel || !selectedEntityId) return undefined;
        const entity = uiModel.entities.find(e => e.entityId === selectedEntityId);
        if (!entity || entity.type !== 'LINE') return undefined;

        const currentStartX = (entity.geometryDetails?.startX || entity.uiGeom.x || 0);
        const currentStartY = (entity.geometryDetails?.startY || entity.uiGeom.y || 0);
        const currentEndX = (entity.geometryDetails?.endX || entity.uiGeom.x || 0);
        const currentEndY = (entity.geometryDetails?.endY || entity.uiGeom.y || 0);

        const worldDx = currentWorldX - transformState.startWorldX;
        const worldDy = currentWorldY - transformState.startWorldY;

        let newStartX = currentStartX, newStartY = currentStartY, newEndX = currentEndX, newEndY = currentEndY;
        if (controlPointType === 'line-start') {
            newStartX = currentStartX + worldDx;
            newStartY = currentStartY + worldDy;
        } else if (controlPointType === 'line-end') {
            newEndX = currentEndX + worldDx;
            newEndY = currentEndY + worldDy;
        }

        const centerX = (newStartX + newEndX) / 2;
        const centerY = (newStartY + newEndY) / 2;

        setTransformState(prev => ({ ...prev, startWorldX: currentWorldX, startWorldY: currentWorldY }));
        setUiModel(prev => {
            if (!prev) return prev;
            const updatedEntities = prev.entities.map(e => {
                if (e.entityId !== selectedEntityId) return e;
                return {
                    ...e,
                    uiGeom: { ...e.uiGeom, x: centerX, y: centerY },
                    geometryDetails: {
                        ...e.geometryDetails,
                        startX: newStartX,
                        startY: newStartY,
                        endX: newEndX,
                        endY: newEndY
                    }
                };
            });

            const newState = { ...prev, entities: updatedEntities };
            requestAnimationFrame(() => {
                uiModelRendererRef.current?.safeRender(newState, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
            });
            return newState;
        });

        return 1;
    }, [uiModel, selectedEntityId, transformState, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState]);

    const handleArcControlPointTransform = useCallback((controlPointType: ControlPointType, worldX: number, worldY: number) => {
        if (!uiModel || !selectedEntityId) return;
        const entity = uiModel.entities.find(e => e.entityId === selectedEntityId);
        if (!entity || entity.type !== 'ARC') return;
        
        const deltaX = worldX - transformState.startWorldX;
        const deltaY = worldY - transformState.startWorldY;
        
        // 计算新的ARC参数
        let newCenterX = entity.uiGeom.x;
        let newCenterY = entity.uiGeom.y;
        let newRadius = entity.geometryDetails?.radius || 1;
        let newStartAngle = entity.geometryDetails?.startAngle || 0;
        let newEndAngle = entity.geometryDetails?.endAngle || 90;
        
        // 根据控制点类型进行不同的变换
        if (controlPointType === 'top-left') {
            // 移动整个圆弧（圆心）
            newCenterX = entity.uiGeom.x + deltaX;
            newCenterY = entity.uiGeom.y + deltaY;
        } else if (controlPointType === 'top-right') {
            // 调整半径
            const centerX = entity.uiGeom.x;
            const centerY = entity.uiGeom.y;
            newRadius = Math.max(0.1, Math.sqrt(
                Math.pow(worldX - centerX, 2) + 
                Math.pow(worldY - centerY, 2)
            ));
        } else if (controlPointType === 'bottom-left') {
            // 调整起始角度
            const centerX = entity.uiGeom.x;
            const centerY = entity.uiGeom.y;
            const dx = worldX - centerX;
            const dy = centerY - worldY; // 注意：Y轴方向取反
            const newAngle = Math.atan2(dy, dx) * 180 / Math.PI;
            newStartAngle = ((newAngle % 360) + 360) % 360;
        } else if (controlPointType === 'bottom-right') {
            // 调整结束角度
            const centerX = entity.uiGeom.x;
            const centerY = entity.uiGeom.y;
            const dx = worldX - centerX;
            const dy = centerY - worldY; // 注意：Y轴方向取反
            const newAngle = Math.atan2(dy, dx) * 180 / Math.PI;
            newEndAngle = ((newAngle % 360) + 360) % 360;
        }
        
        // 直接更新UI Model
        setUiModel(prev => {
            if (!prev) return prev;
            
            const updatedEntities = prev.entities.map(e => {
                if (e.entityId !== selectedEntityId) return e;
                
                return {
                    ...e,
                    uiGeom: { 
                        ...e.uiGeom, 
                        x: newCenterX, 
                        y: newCenterY 
                    },
                    geometryDetails: {
                        ...e.geometryDetails,
                        centerX: newCenterX,
                        centerY: newCenterY,
                        radius: newRadius,
                        startAngle: newStartAngle,
                        endAngle: newEndAngle
                    }
                };
            });
            
            const newModel = { ...prev, entities: updatedEntities };
            
            // !!! 关键：在setUiModel内部直接渲染 !!!
            requestAnimationFrame(() => {
                if (uiModelRendererRef.current) {
                    uiModelRendererRef.current.safeRender(
                        newModel, 
                        selectedEntityIds, 
                        gridConfig.enabled, 
                        alignmentGuides, 
                        selectionBox, 
                        creationState
                    );
                }
            });
            
            return newModel;
        });
        
        // 更新变换状态
        setTransformState(prevState => ({ 
            ...prevState, 
            startWorldX: worldX, 
            startWorldY: worldY 
        }));
        
        // 创建UPDATE_ARC操作
        const arcOperation: EditOperation = {
            opId: generateId(),
            type: "UPDATE_ARC",
            entityId: selectedEntityId,
            payload: {
                centerX: newCenterX,
                centerY: newCenterY,
                radius: newRadius,
                startAngle: newStartAngle,
                endAngle: newEndAngle
            }
        };
        
        // 更新待处理操作
        setPendingOperations(prev => {
            const filteredPrev = prev.filter(op => 
                !(op.entityId === selectedEntityId && op.type === "UPDATE_ARC")
            );
            return [...filteredPrev, arcOperation];
        });
    }, [uiModel, selectedEntityId, transformState, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState]);

    const handleScale = useCallback((currentWorldX: number, currentWorldY: number): number | undefined => {
        const { 
            pivotWorldX, pivotWorldY, 
            startScale, startEntityPositions, startEntityScales, 
            controlPointType, startWorldX, startWorldY, accumulatedScale 
        } = transformState;

        // 如果是直线端点控制点，调用专用函数
        if (controlPointType === 'line-start' || controlPointType === 'line-end') {
            return handleLineScale(controlPointType!, currentWorldX, currentWorldY);
        }

        // 如果是圆弧控制点，调用专用函数
        if (controlPointType && selectedEntityId) {
            const entity = uiModel?.entities.find(e => e.entityId === selectedEntityId);
            if (entity?.type === 'ARC') {
                handleArcControlPointTransform(controlPointType, currentWorldX, currentWorldY);
                return 1;
            }
        }

        // 计算缩放比例
        const startDx = startWorldX - pivotWorldX;
        const startDy = startWorldY - pivotWorldY;
        const currentDx = currentWorldX - pivotWorldX;
        const currentDy = currentWorldY - pivotWorldY;

        const startDistance = Math.sqrt(startDx * startDx + startDy * startDy);
        const currentDistance = Math.sqrt(currentDx * currentDx + currentDy * currentDy);
        if (startDistance < 0.001) return undefined;

        let scaleFactor = currentDistance / startDistance;
        const MIN_SCALE_FACTOR = 0.1;
        const MAX_SCALE_FACTOR = 10;
        scaleFactor = Math.max(MIN_SCALE_FACTOR, Math.min(MAX_SCALE_FACTOR, scaleFactor));

        // 计算累积缩放比例
        const totalScaleFactor = accumulatedScale * scaleFactor;

        // 更新状态
        setTransformState(prev => ({
            ...prev,
            startWorldX: currentWorldX,
            startWorldY: currentWorldY,
            startScale: startScale * scaleFactor,
            accumulatedScale: totalScaleFactor
        }));

        setOperationStatus(prev => ({ 
            ...prev, 
            message: `缩放中: ${(totalScaleFactor * 100).toFixed(1)}%` 
        }));

        // 更新UI模型
        setUiModel(prev => {
            if (!prev) return prev;
            
            const updatedEntities = prev.entities.map(entity => {
                if (!selectedEntityIds.includes(entity.entityId)) return entity;
                
                const startPosition = startEntityPositions[entity.entityId];
                const startEntityScale = startEntityScales[entity.entityId] || 1;
                if (!startPosition) return entity;

                // 计算新位置
                const dx = startPosition.x - pivotWorldX;
                const dy = startPosition.y - pivotWorldY;
                const newX = pivotWorldX + dx * scaleFactor;
                const newY = pivotWorldY + dy * scaleFactor;
                
                let newScale = Math.max(0.01, Math.min(100, startEntityScale * scaleFactor));
                let updatedGeometryDetails = entity.geometryDetails || {};
                let updatedUiText = entity.uiText;

                // 根据实体类型处理缩放
                switch (entity.type) {
                    case 'LWPOLYLINE':
                        if (entity.geometryDetails?.points) {
                            updatedGeometryDetails = {
                                ...entity.geometryDetails,
                                points: entity.geometryDetails.points.map((point: any) => ({
                                    x: pivotWorldX + (point.x - pivotWorldX) * scaleFactor,
                                    y: pivotWorldY + (point.y - pivotWorldY) * scaleFactor
                                }))
                            };
                        }
                        break;
                    case 'LINE':
                        const startX = entity.geometryDetails?.startX || startPosition.x;
                        const startY = entity.geometryDetails?.startY || startPosition.y;
                        const endX = entity.geometryDetails?.endX || startPosition.x;
                        const endY = entity.geometryDetails?.endY || startPosition.y;
                        updatedGeometryDetails = {
                            ...entity.geometryDetails,
                            startX: pivotWorldX + (startX - pivotWorldX) * scaleFactor,
                            startY: pivotWorldX + (startY - pivotWorldY) * scaleFactor,
                            endX: pivotWorldX + (endX - pivotWorldX) * scaleFactor,
                            endY: pivotWorldX + (endY - pivotWorldY) * scaleFactor
                        };
                        break;
                    case 'CIRCLE':
                    case 'ARC':
                        updatedGeometryDetails = {
                            ...entity.geometryDetails,
                            radius: (entity.geometryDetails?.radius || 1) * scaleFactor
                        };
                        break;
                    case 'TEXT':
                    case 'MTEXT':
                        // 文字实体的缩放实际上是字体大小变化
                        const fontSizeScale = Math.sqrt(scaleFactor);
                        newScale = Math.max(0.01, Math.min(100, startEntityScale * scaleFactor));
                        if (entity.uiText) {
                            updatedUiText = { 
                                ...entity.uiText, 
                                fontSize: (entity.uiText.fontSize || 1) * fontSizeScale 
                            };
                            
                            // 对于文字实体，创建或更新EDIT_TEXT操作
                            const editTextOp: EditOperation = {
                                opId: generateId(),
                                type: "EDIT_TEXT",
                                entityId: entity.entityId,
                                payload: {
                                    newText: entity.uiText.content || '',
                                    newFontSize: updatedUiText.fontSize,
                                    keepStyle: true
                                }
                            };
                            
                            setPendingOperations(prevOps => {
                                // 移除已有的文字编辑操作（如果存在）
                                const filtered = prevOps.filter(op => 
                                    !(op.entityId === entity.entityId && op.type === "EDIT_TEXT")
                                );
                                return [...filtered, editTextOp];
                            });
                        }
                        break;
                    case 'POINT':
                        // 点实体只需要更新位置
                        break;
                    default:
                        // 其他实体类型保持原有缩放逻辑
                        break;
                }

                return {
                    ...entity,
                    uiGeom: { ...entity.uiGeom, x: newX, y: newY, scale: newScale },
                    geometryDetails: updatedGeometryDetails,
                    uiText: updatedUiText
                };
            });

            return { ...prev, entities: updatedEntities };
        });

        return scaleFactor;
    }, [transformState, selectedEntityIds, uiModel]);

    const updateCreateEntityOperation = useCallback((entityId: string, updates: Partial<UiModelEntity>) => {
        setPendingOperations(prev => {
            const existingOpIndex = prev.findIndex(op => op.entityId === entityId && op.type === "CREATE_ENTITY");
            if (existingOpIndex >= 0) {
                const updatedOps = [...prev];
                const existingOp = updatedOps[existingOpIndex];
                if (!existingOp.payload.entityData) return prev;
                updatedOps[existingOpIndex] = {
                    ...existingOp,
                    payload: {
                        ...existingOp.payload,
                        entityData: { ...existingOp.payload.entityData, ...updates }
                    }
                };
                return updatedOps;
            }
            return prev;
        });
    }, []);

    const handleTransformEnd = useCallback(() => {
        if (transformState.mode === 'none' || !uiModel) return;

        // 处理ARC实体的控制点变换
        if (transformState.controlPointType && selectedEntityId) {
            const entity = uiModel.entities.find(e => e.entityId === selectedEntityId);
            if (entity?.type === 'ARC') {
                // 对于ARC实体的控制点变换，已经实时创建了UPDATE_ARC操作
                // 这里只需要结束变换状态
                setTransformState({
                    mode: 'none',
                    controlPointType: undefined,
                    startWorldX: 0,
                    startWorldY: 0,
                    startScale: 1,
                    startEntityPositions: {},
                    startEntityScales: {},
                    pivotWorldX: 0,
                    pivotWorldY: 0,
                    accumulatedScale: 1
                });
                setIsDragging(false);
                setDragStartPos(null);
                setDragEntityId(null);
                setDragEntityIds([]);
                setDragStartState(null);
                setDragStartPositions({});
                setAlignmentGuides([]);
                
                // 重新渲染
                uiModelRendererRef.current?.safeRender(
                    uiModel, 
                    selectedEntityIds, 
                    gridConfig.enabled, 
                    alignmentGuides, 
                    selectionBox, 
                    creationState
                );
                
                setOperationStatus({ type: null, message: '' });
                viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
                message.success("圆弧已更新");
                return;
            }
        }

        // 处理直线端点控制点
        if (transformState.controlPointType === 'line-start' || transformState.controlPointType === 'line-end') {
            const operations: EditOperation[] = selectedEntityIds.map(entityId => {
                const entity = uiModel.entities.find(e => e.entityId === entityId);
                if (!entity || entity.type !== 'LINE') return null;
                
                // 获取当前直线端点位置
                const currentStartX = (entity.geometryDetails?.startX || entity.uiGeom.x || 0);
                const currentStartY = (entity.geometryDetails?.startY || entity.uiGeom.y || 0);
                const currentEndX = (entity.geometryDetails?.endX || entity.uiGeom.x || 0);
                const currentEndY = (entity.geometryDetails?.endY || entity.uiGeom.y || 0);
                
                const existingCreateOp = pendingOperations.find(op => op.entityId === entityId && op.type === "CREATE_ENTITY");
                if (existingCreateOp) {
                    return {
                        ...existingCreateOp,
                        payload: {
                            ...existingCreateOp.payload,
                            entityData: {
                                ...existingCreateOp.payload.entityData,
                                geometryDetails: {
                                    ...entity.geometryDetails,
                                    startX: currentStartX,
                                    startY: currentStartY,
                                    endX: currentEndX,
                                    endY: currentEndY
                                },
                                uiGeom: entity.uiGeom
                            }
                        }
                    };
                } else {
                    return {
                        opId: generateId(),
                        type: "UPDATE_GEOMETRY",
                        entityId: entityId,
                        payload: {
                            startX: currentStartX,
                            startY: currentStartY,
                            endX: currentEndX,
                            endY: currentEndY
                        }
                    };
                }
            }).filter(Boolean) as EditOperation[];

            setPendingOperations(prev => {
                const filteredPrev = prev.filter(op => !(op.type === "CREATE_ENTITY" && selectedEntityIds.includes(op.entityId)));
                return [...filteredPrev, ...operations];
            });
            
            message.success(`已调整直线${transformState.controlPointType === 'line-start' ? '起点' : '终点'}`);
        } 
        // 处理缩放操作
        else if (transformState.mode === 'scale') {
            const finalOperations: EditOperation[] = [];
            const processedEntities = new Set<string>();
            
            selectedEntityIds.forEach(entityId => {
                const entity = uiModel.entities.find(e => e.entityId === entityId);
                const startPosition = transformState.startEntityPositions[entityId];
                const startScale = transformState.startEntityScales[entityId] || 1;
                
                if (!entity || !startPosition || processedEntities.has(entityId)) return;
                processedEntities.add(entityId);

                const dx = entity.uiGeom.x - startPosition.x;
                const dy = entity.uiGeom.y - startPosition.y;
                const currentScale = entity.uiGeom.scale || 1;
                
                const scaleRatio = transformState.accumulatedScale;
                const cadDx = parseFloat((dx / CAD_TO_UI_SCALE).toFixed(8));
                const cadDy = parseFloat((-dy / CAD_TO_UI_SCALE).toFixed(8));

                const existingScaleOpIndex = pendingOperations.findIndex(op => 
                    op.entityId === entityId && 
                    op.type === "SCALE_ENTITY"
                );

                // 文字实体特殊处理
                if (entity.type === 'TEXT' || entity.type === 'MTEXT') {
                    const startFontSize = (entity.uiText?.fontSize || 1) / (transformState.accumulatedScale || 1);
                    const currentFontSize = entity.uiText?.fontSize || 1;
                    const newFontSize = Math.max(0.1, Math.min(100, currentFontSize));
                    
                    const textOp: EditOperation = {
                        opId: generateId(),
                        type: "EDIT_TEXT",
                        entityId: entityId,
                        payload: { 
                            newText: entity.uiText?.content || '',
                            newFontSize: newFontSize,
                            keepStyle: true
                        }
                    };
                    
                    finalOperations.push(textOp);
                }
                else if (existingScaleOpIndex >= 0) {
                    const existingOp = pendingOperations[existingScaleOpIndex];
                    const combinedScale = (existingOp.payload.scale || 1) * scaleRatio;
                    
                    const updatedOp: EditOperation = {
                        ...existingOp,
                        payload: {
                            ...existingOp.payload,
                            scale: combinedScale,
                            dx: existingOp.payload.dx + cadDx,
                            dy: existingOp.payload.dy + cadDy
                        }
                    };
                    
                    finalOperations.push(updatedOp);
                } else {
                    const newOp: EditOperation = {
                        opId: generateId(),
                        type: "SCALE_ENTITY",
                        entityId: entityId,
                        payload: { 
                            scale: scaleRatio,
                            dx: cadDx, 
                            dy: cadDy 
                        }
                    };
                    
                    finalOperations.push(newOp);
                }
            });

            // 更新待处理操作
            setPendingOperations(prev => {
                // 移除已有的缩放操作
                const filteredPrev = prev.filter(op => 
                    !(selectedEntityIds.includes(op.entityId) && 
                    (op.type === "SCALE_ENTITY" || 
                    op.type === "EDIT_TEXT"))
                );
                // 添加新的/更新的操作
                return [...filteredPrev, ...finalOperations];
            });
            
            message.success(`已缩放 ${selectedEntityIds.length} 个实体`);
        }

        // 重置状态
        setOperationStatus({ type: null, message: '' });
        setTransformState({
            mode: 'none',
            controlPointType: undefined,
            startWorldX: 0,
            startWorldY: 0,
            startScale: 1,
            startEntityPositions: {},
            startEntityScales: {},
            pivotWorldX: 0,
            pivotWorldY: 0,
            accumulatedScale: 1
        });
        setIsDragging(false);
        setAlignmentGuides([]);
        
        // 重新渲染
        uiModelRendererRef.current?.safeRender(uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
    }, [transformState, uiModel, selectedEntityIds, pendingOperations, addToHistory]);

    // ================= 鼠标事件处理 =================
    const handleCanvasClick = useCallback((event: React.MouseEvent) => {
        event.stopPropagation();
        if (!uiModelRendererRef.current || !uiModel) return;

        const { x, y } = getCanvasCoordinates(event.clientX, event.clientY);
        const worldPos = uiModelRendererRef.current.screenToWorld(x, y);

        // 粘贴模式优先
        if (isPasting) {
            handlePaste(worldPos.x, worldPos.y);
            return;
        }

        if (creationState.mode !== 'none') {
            handleCreateClick(worldPos.x, worldPos.y);
            return;
        }

        const clickedEntityId = uiModelRendererRef.current.getEntityAtPoint(x, y, uiModel);

        if (event.ctrlKey || event.metaKey) {
            if (clickedEntityId) {
                if (selectedEntityIds.includes(clickedEntityId)) {
                    setSelectedEntityIds(prev => prev.filter(id => id !== clickedEntityId));
                } else {
                    setSelectedEntityIds(prev => [...prev, clickedEntityId]);
                }
            }
        } else {
            if (clickedEntityId) {
                setSelectedEntityIds([clickedEntityId]);
                handleSelectEntity(clickedEntityId);
            } else {
                setSelectedEntityIds([]);
                handleSelectEntity(null);
            }
        }
    }, [uiModel, creationState, isPasting, selectedEntityIds, getCanvasCoordinates, handlePaste, handleCreateClick, handleSelectEntity]);

    const handleMouseDown = useCallback((event: React.MouseEvent) => {
        if (!uiModelRendererRef.current || !uiModel) return;

        const { x, y } = getCanvasCoordinates(event.clientX, event.clientY);
        const worldPos = getWorldCoordinates(event.clientX, event.clientY);

        // 粘贴模式
        if (isPasting) {
            // 在粘贴模式下，点击就是确认粘贴
            return;
        }

        if (creationState.mode !== 'none') return;

        if (event.altKey) {
            setIsAltPanning(true);
            setAltPanStartPos({ x: event.clientX, y: event.clientY });
            uiModelRendererRef.current.setAltPanning(true, event.clientX, event.clientY);
            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'grab');
            return;
        }

        const controlPoint = uiModelRendererRef.current.getControlPointAt(x, y, uiModel.entities, selectedEntityIds);
        if (controlPoint) {
            const clickedEntity = uiModel.entities.find(e => e.entityId === selectedEntityIds[0]);
            if (!clickedEntity || clickedEntity.type !== 'POINT') {
                event.preventDefault();
                event.stopPropagation();
                handleTransformStart(controlPoint);
                setIsDragging(true);
                setDragStartPos({ x: event.clientX, y: event.clientY, screenX: x, screenY: y });
                viewerContainerRef.current && (viewerContainerRef.current.style.cursor = controlPoint.type === 'line-start' || controlPoint.type === 'line-end' ? 'move' : 'nwse-resize');
                return;
            }
        }

        const clickedEntityId = uiModelRendererRef.current.getEntityAtPoint(x, y, uiModel);
        const clickedSelectedEntity = clickedEntityId && selectedEntityIds.includes(clickedEntityId);

        if (clickedSelectedEntity || clickedEntityId) {
            const clickedEntity = uiModel.entities.find(e => e.entityId === (clickedEntityId || selectedEntityIds[0]));
            
            // 对于 POINT 实体，总是允许拖拽，无论是否点击到控制点
            if (clickedEntity?.type === 'POINT') {
                setIsDragging(true);
                setDragStartPos({ x: event.clientX, y: event.clientY, screenX: x, screenY: y });
                setDragEntityId(clickedEntityId);
                const entitiesToDrag = clickedSelectedEntity ? selectedEntityIds : [clickedEntityId!];
                setDragEntityIds(entitiesToDrag);

                const startState = JSON.parse(JSON.stringify(uiModel));
                setDragStartState(startState);
                const startPositions: Record<string, { x: number, y: number }> = {};
                entitiesToDrag.forEach(entityId => {
                    const entity = uiModel.entities.find(e => e.entityId === entityId);
                    if (entity) {
                        startPositions[entityId] = { x: entity.uiGeom.x, y: entity.uiGeom.y };
                    }
                });
                setDragStartPositions(startPositions);

                if (!clickedSelectedEntity) {
                    if (event.ctrlKey || event.metaKey) {
                        setSelectedEntityIds(prev => [...prev, clickedEntityId!]);
                    } else {
                        setSelectedEntityIds([clickedEntityId!]);
                        handleSelectEntity(clickedEntityId!);
                    }
                }

                viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'grabbing');
                return;
            }
            
            // 其他实体类型的原有逻辑
            const controlPoint = uiModelRendererRef.current.getControlPointAt(x, y, uiModel.entities, [clickedEntityId || selectedEntityIds[0]]);
            if (controlPoint && !(clickedEntity?.type === 'POINT')) {
                event.preventDefault();
                event.stopPropagation();
                handleTransformStart(controlPoint);
                setIsDragging(true);
                setDragStartPos({ x: event.clientX, y: event.clientY, screenX: x, screenY: y });
                viewerContainerRef.current && (viewerContainerRef.current.style.cursor = controlPoint.type === 'line-start' || controlPoint.type === 'line-end' ? 'move' : 'nwse-resize');
                return;
            }

            setIsDragging(true);
            setDragStartPos({ x: event.clientX, y: event.clientY, screenX: x, screenY: y });
            setDragEntityId(clickedEntityId);
            const entitiesToDrag = clickedSelectedEntity ? selectedEntityIds : [clickedEntityId!];
            setDragEntityIds(entitiesToDrag);

            const startState = JSON.parse(JSON.stringify(uiModel));
            setDragStartState(startState);
            const startPositions: Record<string, { x: number, y: number }> = {};
            entitiesToDrag.forEach(entityId => {
                const entity = uiModel.entities.find(e => e.entityId === entityId);
                if (entity) {
                    startPositions[entityId] = { x: entity.uiGeom.x, y: entity.uiGeom.y };
                }
            });
            setDragStartPositions(startPositions);

            if (!clickedSelectedEntity) {
                if (event.ctrlKey || event.metaKey) {
                    setSelectedEntityIds(prev => [...prev, clickedEntityId!]);
                } else {
                    setSelectedEntityIds([clickedEntityId!]);
                    handleSelectEntity(clickedEntityId!);
                }
            }

            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'grabbing');
        } else {
            setIsSelecting(true);
            setSelectionStartPos(worldPos);
            setSelectionBox({ startX: worldPos.x, startY: worldPos.y, endX: worldPos.x, endY: worldPos.y });
            if (!(event.ctrlKey || event.metaKey)) {
                setSelectedEntityIds([]);
                handleSelectEntity(null);
            }
            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'crosshair');
        }
    }, [uiModel, creationState, selectedEntityIds, isPasting, getCanvasCoordinates, getWorldCoordinates, handleTransformStart, handleSelectEntity]);

    const handleMouseMove = useCallback((e: React.MouseEvent) => {
        if (!uiModelRendererRef.current) return;

        const { x, y } = getCanvasCoordinates(e.clientX, e.clientY);
        const worldPos = getWorldCoordinates(e.clientX, e.clientY);

        // 更新鼠标位置到ref
        mousePositionRef.current = {
            x: e.clientX,
            y: e.clientY,
            worldX: worldPos.x,
            worldY: worldPos.y
        };

        // 限制更新频率：每100ms更新一次显示
        const now = Date.now();
        if (now - lastMouseUpdateRef.current > 100) {
            lastMouseUpdateRef.current = now;
            setMousePositionVersion(prev => prev + 1);
        }

        // 从ref获取最新状态
        const state = latestStateRef.current;
        if (!state.uiModel) return;

        // 粘贴模式下更新预览
        if (state.isPasting) {
            updatePastePreview(worldPos.x, worldPos.y);
            const renderNow = Date.now();
            if (renderNow - lastRenderTimeRef.current > 16) {
                uiModelRendererRef.current?.safeRender(
                    state.uiModel, 
                    state.selectedEntityIds, 
                    state.gridConfig.enabled, 
                    state.alignmentGuides,
                    state.selectionBox,
                    state.creationState
                );
                lastRenderTimeRef.current = renderNow;
            }
            return;
        }

        if (state.creationState.mode !== 'none') {
            handleCreateMouseMove(worldPos.x, worldPos.y);
            const renderNow = Date.now();
            if (renderNow - lastRenderTimeRef.current > 16) {
                uiModelRendererRef.current?.safeRender(
                    state.uiModel, 
                    state.selectedEntityIds, 
                    state.gridConfig.enabled, 
                    state.alignmentGuides,
                    state.selectionBox,
                    state.creationState
                );
                lastRenderTimeRef.current = renderNow;
            }
            return;
        }

        if (state.isAltPanning && state.altPanStartPos) {
            const dx = e.clientX - state.altPanStartPos.x;
            const dy = e.clientY - state.altPanStartPos.y;
            if (uiModelRendererRef.current.handleAltPanMove(dx, dy)) {
                setAltPanStartPos({ x: e.clientX, y: e.clientY });
                uiModelRendererRef.current.updateAltPanStart(e.clientX, e.clientY);
                uiModelRendererRef.current.safeRender(
                    state.uiModel, 
                    state.selectedEntityIds, 
                    state.gridConfig.enabled, 
                    state.alignmentGuides,
                    state.selectionBox,
                    state.creationState
                );
                lastRenderTimeRef.current = Date.now();
            }
            return;
        }

        if (state.isSelecting && state.selectionStartPos) {
            const currentBox = { 
                startX: state.selectionStartPos.x, 
                startY: state.selectionStartPos.y, 
                endX: worldPos.x, 
                endY: worldPos.y 
            };
            setSelectionBox(currentBox);
            const renderNow = Date.now();
            if (renderNow - lastRenderTimeRef.current > 16) {
                uiModelRendererRef.current.safeRender(
                    state.uiModel, 
                    state.selectedEntityIds, 
                    state.gridConfig.enabled, 
                    state.alignmentGuides,
                    currentBox,
                    state.creationState
                );
                lastRenderTimeRef.current = renderNow;
            }
            return;
        }

        if (state.transformState.mode !== 'none') {
            const { controlPointType } = state.transformState;
        
            // 检查是否是 ARC 控制点
            if (controlPointType && selectedEntityId) {
                const entity = state.uiModel.entities.find(e => e.entityId === selectedEntityId);
                if (entity?.type === 'ARC') {
                    handleArcControlPointTransform(controlPointType, worldPos.x, worldPos.y);
                    return;
                }
            }
            
            if (state.transformState.controlPointType === 'line-start' || state.transformState.controlPointType === 'line-end') {
                handleLineScale(state.transformState.controlPointType!, worldPos.x, worldPos.y);
                setOperationStatus(prev => ({ 
                    ...prev, 
                    message: `拖动直线${state.transformState.controlPointType === 'line-start' ? '起点' : '终点'}...` 
                }));
            } else if (state.transformState.mode === 'scale') {
                const scaleFactor = handleScale(worldPos.x, worldPos.y);
            }

            const guides = detectAlignmentGuides(state.uiModel.entities, state.selectedEntityIds);
            setAlignmentGuides(guides);
            uiModelRendererRef.current?.safeRender(
                state.uiModel, 
                state.selectedEntityIds, 
                state.gridConfig.enabled, 
                guides,
                state.selectionBox,
                state.creationState
            );
            return;
        }

        if (state.isDragging && state.dragStartPos && state.dragEntityIds.length > 0 && !e.altKey) {
            const totalDx = (e.clientX - state.dragStartPos.x) / (uiModelRendererRef.current?.getScale() || 1);
            const totalDy = (e.clientY - state.dragStartPos.y) / (uiModelRendererRef.current?.getScale() || 1);

            if (state.dragStartState && state.dragStartPositions) {
                const updatedEntities = state.dragStartState.entities.map(entity => {
                    if (!state.dragEntityIds.includes(entity.entityId)) return entity;
                    const startPos = state.dragStartPositions[entity.entityId];
                    if (!startPos) return entity;

                    const newCenterX = startPos.x + totalDx;
                    const newCenterY = startPos.y + totalDy;
                    let updatedGeometryDetails = entity.geometryDetails;

                    // 专门处理 POINT 实体
                    if (entity.type === 'POINT') {
                        return {
                            ...entity,
                            uiGeom: { ...entity.uiGeom, x: newCenterX, y: newCenterY },
                            geometryDetails: updatedGeometryDetails
                        };
                    }

                    switch (entity.type) {
                        case 'LWPOLYLINE':
                            if (entity.geometryDetails?.points) {
                                updatedGeometryDetails = {
                                    ...entity.geometryDetails,
                                    points: entity.geometryDetails.points.map((point: any) => ({
                                        x: point.x + totalDx,
                                        y: point.y + totalDy
                                    }))
                                };
                            }
                            break;
                        case 'LINE':
                            const startX = entity.geometryDetails?.startX || entity.uiGeom.x;
                            const startY = entity.geometryDetails?.startY || entity.uiGeom.y;
                            const endX = entity.geometryDetails?.endX || entity.uiGeom.x;
                            const endY = entity.geometryDetails?.endY || entity.uiGeom.y;
                            updatedGeometryDetails = {
                                ...entity.geometryDetails,
                                startX: startX + totalDx,
                                startY: startY + totalDy,
                                endX: endX + totalDx,
                                endY: endY + totalDy
                            };
                            break;
                    }

                    return {
                        ...entity,
                        uiGeom: { ...entity.uiGeom, x: newCenterX, y: newCenterY },
                        geometryDetails: updatedGeometryDetails
                    };
                });
                
                setUiModel({ ...state.dragStartState, entities: updatedEntities });
            }

            const guides = detectAlignmentGuides(state.uiModel.entities, state.dragEntityIds);
            setAlignmentGuides(guides);
        }

        const renderNow = Date.now();
        if (renderNow - lastRenderTimeRef.current > 16) {
            uiModelRendererRef.current.safeRender(
                state.uiModel, 
                state.selectedEntityIds, 
                state.gridConfig.enabled, 
                state.alignmentGuides,
                state.selectionBox,
                state.creationState
            );
            lastRenderTimeRef.current = renderNow;
        }
    }, [
        getCanvasCoordinates, getWorldCoordinates, updatePastePreview, handleCreateMouseMove, 
        handleArcControlPointTransform, handleLineScale, handleScale, detectAlignmentGuides, 
        selectedEntityId
    ]);

    // ================= 渲染鼠标位置 =================
    const mousePositionDisplay = useMemo(() => {
        if (mousePositionRef.current) {
            return `坐标: X=${mousePositionRef.current.worldX.toFixed(2)}, Y=${mousePositionRef.current.worldY.toFixed(2)}`;
        }
        return '坐标: --';
    }, [mousePositionVersion]);

    const handleMouseUp = useCallback(() => {
        if (isAltPanning) {
            setIsAltPanning(false);
            setAltPanStartPos(null);
            uiModelRendererRef.current?.setAltPanning(false, 0, 0);
            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
        }

        if (isSelecting && selectionBox && uiModelRendererRef.current && uiModel) {
            setIsSelecting(false);
            const selectedIds = uiModelRendererRef.current.getEntitiesInBox(selectionBox, uiModel);
            setSelectedEntityIds(prev => {
                const event = window.event as MouseEvent;
                if (event && (event.ctrlKey || event.metaKey)) {
                    const newIds = [...prev];
                    selectedIds.forEach(id => !newIds.includes(id) && newIds.push(id));
                    return newIds;
                }
                return selectedIds;
            });
            selectedIds.length > 0 ? handleSelectEntity(selectedIds[0]) : handleSelectEntity(null);
            setSelectionBox(null);
            setSelectionStartPos(null);
            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
            setOperationStatus({ type: null, message: '' });
        }

        if (transformState.mode !== 'none') {
            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
            handleTransformEnd();
            setTransformState({
                mode: 'none',
                controlPointType: undefined,
                startWorldX: 0,
                startWorldY: 0,
                startScale: 1,
                startEntityPositions: {},
                startEntityScales: {},
                pivotWorldX: 0,
                pivotWorldY: 0,
                accumulatedScale: 1
            });
            setIsDragging(false);
            setDragStartPos(null);
            setDragEntityId(null);
            setDragEntityIds([]);
            return;
        }

        if (isDragging && dragStartPos && dragEntityIds.length > 0) {
            if (!uiModelRendererRef.current || !uiModel) return;
            const mouseEvent = window.event as MouseEvent;
            if (!mouseEvent) return;

            const { x: endScreenX, y: endScreenY } = getCanvasCoordinates(mouseEvent.clientX, mouseEvent.clientY);
            const endWorldPos = uiModelRendererRef.current.screenToWorld(endScreenX, endScreenY);
            const startWorldPos = uiModelRendererRef.current.screenToWorld(dragStartPos.screenX, dragStartPos.screenY);

            const totalWorldDx = endWorldPos.x - startWorldPos.x;
            const totalWorldDy = endWorldPos.y - startWorldPos.y;

            const hasActualMovement = () => Math.abs(totalWorldDx) > MIN_DETECTABLE_MOVE || Math.abs(totalWorldDy) > MIN_DETECTABLE_MOVE;

            if (hasActualMovement()) {
                const operations: EditOperation[] = dragEntityIds.map(entityId => {
                    const entity = uiModel.entities.find(e => e.entityId === entityId);
                    const startPos = dragStartPositions[entityId];
                    if (!entity || !startPos) return null;

                    const actualWorldDx = entity.uiGeom.x - startPos.x;
                    const actualWorldDy = entity.uiGeom.y - startPos.y;
                    const cadDx = parseFloat((actualWorldDx / CAD_TO_UI_SCALE).toFixed(6));
                    const cadDy = parseFloat((-actualWorldDy / CAD_TO_UI_SCALE).toFixed(6));

                    const existingCreateOp = pendingOperations.find(op => op.entityId === entityId && op.type === "CREATE_ENTITY");
                    if (existingCreateOp) {
                        return {
                            ...existingCreateOp,
                            payload: {
                                ...existingCreateOp.payload,
                                entityData: {
                                    ...existingCreateOp.payload.entityData,
                                    uiGeom: entity.uiGeom,
                                    geometryDetails: entity.geometryDetails
                                },
                                dx: cadDx,
                                dy: cadDy
                            }
                        };
                    } else {
                        return {
                            opId: generateId(),
                            type: "MOVE_ENTITY",
                            entityId: entityId,
                            payload: { dx: cadDx, dy: cadDy }
                        };
                    }
                }).filter(Boolean) as EditOperation[];

                addToHistory('BATCH_OPERATIONS', `移动 ${dragEntityIds.length} 个实体`, operations, dragStartState || uiModel, uiModel, undefined, dragEntityIds, dragStartPositions);
                setPendingOperations(prev => {
                    const filteredPrev = prev.filter(op => !(op.type === "CREATE_ENTITY" && dragEntityIds.includes(op.entityId)));
                    const existingIds = filteredPrev.map(op => op.opId);
                    const newOps = operations.filter(op => !existingIds.includes(op.opId));
                    return [...filteredPrev, ...newOps];
                });
                message.success(`移动了 ${dragEntityIds.length} 个实体`);
            } else {
                dragStartState && setUiModel(dragStartState);
            }

            setOperationStatus({ type: null, message: '' });
            setIsDragging(false);
            setDragStartPos(null);
            setDragEntityId(null);
            setDragEntityIds([]);
            setDragStartState(null);
            setDragStartPositions({});
            viewerContainerRef.current && (viewerContainerRef.current.style.cursor = 'default');
        }

        setAlignmentGuides([]);
    }, [isAltPanning, isSelecting, selectionBox, uiModel, transformState, isDragging, dragStartPos, dragEntityIds, dragStartState, dragStartPositions, pendingOperations, getCanvasCoordinates, addToHistory, handleSelectEntity, handleTransformEnd]);

    const handleMouseLeave = useCallback((event: React.MouseEvent) => {
        if (viewerShellRef.current) {
            const rect = viewerShellRef.current.getBoundingClientRect();
            const { clientX: x, clientY: y } = event;
            const isInsideShell = x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
            if (isInsideShell) return;
        }
        handleMouseUp();
    }, [handleMouseUp]);

    // ================= 文字编辑处理 =================

    const updatePendingOperations = useCallback((newOperation: EditOperation) => {
        setPendingOperations(prev => {
            const filtered = prev.filter(op => !(op.entityId === newOperation.entityId && op.type === newOperation.type));
            return [...filtered, newOperation];
        });
    }, []);

    const handleFinishTextEditModal = useCallback(() => {
        if (!editingEntityId || !uiModel) return;

        const editingEntity = uiModel.entities.find(e => e.entityId === editingEntityId);
        if (!editingEntity) return;

        form.validateFields().then(values => {
            const newText = values.textContent;
            const newFontSize = parseFloat(values.fontSize) || 1;

            if (newText.trim()) {
                const previousState = JSON.parse(JSON.stringify(uiModel));
                
                // 检查是否是新创建的实体（检查 CREATE_ENTITY 操作）
                const createOperationExists = pendingOperations.some(
                    op => op.entityId === editingEntityId && op.type === "CREATE_ENTITY"
                );
                
                // 更新UI Model
                setUiModel(prev => {
                    if (!prev) return prev;
                    const newState = {
                        ...prev,
                        entities: prev.entities.map(entity => entity.entityId === editingEntityId ? {
                            ...entity,
                            uiText: {
                                content: newText,
                                fontSize: newFontSize
                            },
                            bounds: null
                        } : entity)
                    };

                    // 更新待处理操作
                    setPendingOperations(prevOps => {
                        let updatedOps = [...prevOps];
                        
                        if (createOperationExists) {
                            // 对于新创建实体，只更新 CREATE_ENTITY 操作
                            updatedOps = updatedOps.map(op => {
                                if (op.entityId === editingEntityId && op.type === "CREATE_ENTITY") {
                                    return {
                                        ...op,
                                        payload: {
                                            ...op.payload,
                                            entityData: {
                                                ...op.payload.entityData,
                                                uiText: {
                                                    content: newText,
                                                    fontSize: newFontSize
                                                }
                                            }
                                        }
                                    };
                                }
                                return op;
                            });
                        } else {
                            // 对于已有实体，添加 EDIT_TEXT 操作
                            const editOperation: EditOperation = {
                                opId: generateId(),
                                type: "EDIT_TEXT",
                                entityId: editingEntityId,
                                payload: { 
                                    newText, 
                                    newFontSize, 
                                    keepStyle: true 
                                }
                            };
                            
                            updatedOps = updatedOps.filter(op => 
                                !(op.entityId === editingEntityId && op.type === "EDIT_TEXT")
                            );
                            updatedOps.push(editOperation);
                        }
                        return updatedOps;
                    });

                    // 添加到历史记录
                    if (createOperationExists) {
                        // 如果是新创建的实体，更新 CREATE 历史记录
                        const updatedCreateEntity = {
                            ...editingEntity,
                            uiText: {
                                content: newText,
                                fontSize: newFontSize
                            }
                        };
                        
                        addToHistory('CREATE', `创建并编辑文字`, [], previousState, newState, undefined, undefined, undefined, undefined, undefined, updatedCreateEntity);
                    } else {
                        // 对于已有实体，添加 OPERATION 历史记录
                        addToHistory('OPERATION', `更新文字`, [], previousState, newState);
                    }

                    // 立即重新渲染
                    setTimeout(() => {
                        if (uiModelRendererRef.current) {
                            uiModelRendererRef.current.safeRender(
                                newState, 
                                [editingEntityId], 
                                gridConfig.enabled, 
                                alignmentGuides, 
                                selectionBox, 
                                creationState
                            );
                        }
                    }, 0);

                    return newState;
                });

                // 关闭模态框
                setTextEditModalVisible(false);
                setEditingEntityId(null);
                setEditingTextContent("");
                setEditingFontSize(1);
                message.success("文字已保存");
                
            } else {
                message.warning("文字内容不能为空");
            }
        }).catch(error => console.error('表单验证失败:', error));
    }, [editingEntityId, uiModel, form, addToHistory, updatePendingOperations]);

    const handleCancelTextEditModal = useCallback(() => {
        setTextEditModalVisible(false);
        setEditingEntityId(null);
        setEditingTextContent("");
        setEditingFontSize(1);
        form.resetFields();
    }, [form]);

    // ================= 文件处理函数 =================

    const handlePreview = useCallback(async (fileFromUrl?: File) => {
        const selected = fileFromUrl || fileList[0]?.originFileObj;
        if (!selected) {
            message.warning("请先选择一个 DWG/DXF 文件");
            return;
        }

        const actionKey = "dxf-viewer";
        setIsProcessing(true);
        setViewerState("loading");
        message.loading({ content: "正在处理文件...", key: actionKey });

        try {
            const formData = new FormData();
            let fileToSend: File;

            if (selected instanceof File) {
                fileToSend = selected;
            } else if (selected && typeof selected === 'object') {
                const blob = selected as any;
                fileToSend = new File([blob], blob.name || 'unknown.dwg', {
                    type: blob.type || 'application/acad',
                    lastModified: blob.lastModified || Date.now()
                });
            } else {
                throw new Error('无效的文件对象');
            }

            formData.append('file', fileToSend);
            formData.append('fileName', fileToSend.name);
            formData.append('options', JSON.stringify({ preserveCoordinates: true }));

            const response = await fetch(`${apiBaseUrl}/dwg/open`, { method: 'POST', body: formData });
            if (!response.ok) throw new Error(`API调用失败: ${response.status} ${response.statusText}`);

            const apiResult = await response.json();
            if (!apiResult.docId || !apiResult.uiModel) throw new Error('API返回数据格式不正确');

            const normalizedModel: UiModel = {
                docId: apiResult.docId,
                version: apiResult.version || 1,
                entities: apiResult.uiModel.entities.map((entity: any) => ({
                    ...entity,
                    entityId: entity.entityId || generateId(),
                    uiGeom: {
                        x: Number(entity.uiGeom?.x || 0),
                        y: Number(entity.uiGeom?.y || 0),
                        scale: Number(entity.uiGeom?.scale || 1)
                    },
                    type: entity.type || 'UNKNOWN',
                    layer: entity.layer || '0',
                    visible: entity.visible !== false,
                    uiText: entity.uiText || null,
                    geometryDetails: entity.geometryDetails || {},
                    properties: entity.properties || {
                        layer: entity.layer || '0',
                        color: ENTITY_COLOR,
                        lineWeight: 1,
                        lineType: 'solid',
                        visible: true,
                        locked: false,
                        opacity: 1
                    }
                }))
            };

            setUiModel(normalizedModel);
            setPreviewMeta({
                name: fileToSend.name,
                source: fileToSend.name.toLowerCase().endsWith(".dwg") ? "dwg" : "dxf",
                sizeLabel: formatSize(fileToSend.size),
                docId: apiResult.docId,
                version: apiResult.version || 1
            });

            setSelectedEntityId(null);
            setSelectedEntityIds([]);
            setPendingOperations([]);
            setTextEditModalVisible(false);
            setEditingEntityId(null);
            setEditingTextContent("");
            setCreationState({ mode: 'none', points: [], previewEntity: null, creatingEntityId: null, step: 0, options: {} });
            setClipboardEntities([]);
            setCutEntities([]);
            setIsPasting(false);
            setPastePreviewEntities([]);
            setPastePosition(null);
            clearHistory();

            setTimeout(() => {
                if (uiModelRendererRef.current && normalizedModel) {
                    uiModelRendererRef.current.fitToView(normalizedModel);
                    uiModelRendererRef.current.render(normalizedModel, [], gridConfig.enabled, [], null, null);
                    setViewerState("ready");
                    message.success({ content: "加载完成", key: actionKey });
                }
            }, 100);

        } catch (apiError) {
            console.error('调用/api/dwg/open失败:', apiError);
            message.error({ content: '加载失败', key: actionKey });
            setViewerState("error");
        } finally {
            setIsProcessing(false);
        }
    }, [apiBaseUrl, fileList, gridConfig.enabled, clearHistory]);

    const handleUploadChange = useCallback((info: UploadChangeParam<UploadFile<RcFile>>) => {
        const validFileList = info.fileList.filter(file => file.originFileObj instanceof File);
        setFileList(validFileList.slice(-1));
        setPreviewMeta(null);
        setViewerState("idle");
        setUiModel(null);
        setSelectedEntityId(null);
        setSelectedEntityIds([]);
        setPendingOperations([]);
        setMousePosition(null);
        setTextEditModalVisible(false);
        setEditingEntityId(null);
        setEditingTextContent("");
        setCreationState({ mode: 'none', points: [], previewEntity: null, creatingEntityId: null, step: 0, options: {} });
        setClipboardEntities([]);
        setCutEntities([]);
        setIsPasting(false);
        setPastePreviewEntities([]);
        setPastePosition(null);
        clearHistory();
    }, [clearHistory]);

    const handleFileSelect = useCallback(() => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.dwg,.dxf';
        input.style.cssText = 'position: absolute; left: -9999px; top: -9999px;';

        input.onchange = (e: Event) => {
            const target = e.target as HTMLInputElement;
            if (target.files && target.files.length > 0) {
                const file = target.files[0];
                const rcFile = new File([file], file.name, { type: file.type, lastModified: file.lastModified }) as RcFile;
                const enhancedFile: RcFile = Object.create(rcFile, {
                    uid: { value: `upload-${Date.now()}`, writable: true },
                    webkitRelativePath: { value: file.webkitRelativePath || '', writable: true }
                });

                const uploadFile: UploadFile<RcFile> = {
                    uid: enhancedFile.uid,
                    name: file.name,
                    status: 'done',
                    originFileObj: enhancedFile,
                    size: file.size,
                    type: file.type
                };

                const info: UploadChangeParam<UploadFile<RcFile>> = { file: uploadFile, fileList: [uploadFile] };
                handleUploadChange(info);
                setTimeout(() => handlePreview(file), 100);
            }
            input.parentNode?.removeChild(input);
        };

        document.body.appendChild(input);
        input.click();
    }, [handleUploadChange, handlePreview]);

    const mergeScaleOperations = useCallback((operations: EditOperation[]): EditOperation[] => {
        const mergedOps: EditOperation[] = [];
        const entityOperations = new Map<string, EditOperation[]>();
        
        // 按实体分组
        operations.forEach(op => {
            if (op.type === "SCALE_ENTITY") {
                if (!entityOperations.has(op.entityId)) {
                    entityOperations.set(op.entityId, []);
                }
                entityOperations.get(op.entityId)!.push(op);
            } else {
                mergedOps.push(op);
            }
        });
        
        // 合并每个实体的缩放操作
        entityOperations.forEach((ops, entityId) => {
            if (ops.length === 1) {
                mergedOps.push(ops[0]);
            } else {
                // 合并多个缩放操作
                let combinedScale = 1;
                let combinedDx = 0;
                let combinedDy = 0;
                
                ops.forEach(op => {
                    combinedScale *= (op.payload.scale || 1);
                    combinedDx += (op.payload.dx || 0);
                    combinedDy += (op.payload.dy || 0);
                });
                
                mergedOps.push({
                    opId: generateId(),
                    type: "SCALE_ENTITY",
                    entityId: entityId,
                    payload: {
                        scale: combinedScale,
                        dx: combinedDx,
                        dy: combinedDy
                    }
                });
            }
        });
        
        return mergedOps;
    }, []);

    const handleSaveOperations = useCallback(async () => {
        if (!previewMeta?.docId) {
            message.warning("没有需要保存的文档");
            return;
        }

        // 如果是新建的绘图，需要先创建文档
        if (uiModel?.docId.startsWith('new_drawing_')) {
            message.warning("新建的绘图无法保存到服务器");
            // 这里可以添加保存到服务器的逻辑
            return;
        }

        if (!uiModel || pendingOperations.length === 0) {
            message.warning("没有需要保存的修改");
            return;
        }

        const mergedOperations = mergeScaleOperations(pendingOperations);

        setIsProcessing(true);
        try {
            // 根据示例格式格式化操作数据
            const formattedOperations = pendingOperations.map(op => {
                const baseOperation = {
                    opId: op.opId,
                    entityId: op.entityId,
                    type: op.type,
                    payload: {}
                };

                // 根据操作类型格式化payload
                switch (op.type) {
                    case "UPDATE_PROPERTIES":
                        return {
                            ...baseOperation,
                            payload: {
                                properties: {
                                    layer: op.payload.properties?.layer || '0',
                                    color: op.payload.properties?.color || ENTITY_COLOR,
                                    lineWeight: op.payload.properties?.lineWeight || 1,
                                    lineType: op.payload.properties?.lineType || 'solid',
                                    visible: op.payload.properties?.visible !== false,
                                    locked: op.payload.properties?.locked || false,
                                    opacity: op.payload.properties?.opacity || 1
                                }
                            }
                        };
                    
                    case "UPDATE_GEOMETRY":
                        // 提取几何数据 - 只提取确实存在的字段
                        const geometryPayload: Record<string, any> = {};
                        
                        // 检查每个可能的几何字段是否存在
                        const possibleGeometryFields = [
                            'startX', 'startY', 'endX', 'endY', 
                            'centerX', 'centerY', 'radius', 
                            'width', 'height', 'startAngle', 'endAngle'
                        ];
                        
                        possibleGeometryFields.forEach(field => {
                            if (field in op.payload) {
                                geometryPayload[field] = (op.payload as any)[field];
                            }
                        });
                        
                        return {
                            ...baseOperation,
                            payload: geometryPayload
                        };
                    
                    case "MOVE_ENTITY":
                        return {
                            ...baseOperation,
                            payload: {
                                dx: op.payload.dx || 0,
                                dy: op.payload.dy || 0
                            }
                        };
                    
                    case "EDIT_TEXT":
                        return {
                            ...baseOperation,
                            payload: {
                                newText: op.payload.newText || '',
                                newFontSize: op.payload.newFontSize || 1,
                                keepStyle: op.payload.keepStyle !== false
                            }
                        };
                    
                    case "SCALE_ENTITY":
                        // 如果是文字实体，转换为 EDIT_TEXT 操作
                        const entity = uiModel.entities.find(e => e.entityId === op.entityId);
                        if (entity && (entity.type === 'TEXT' || entity.type === 'MTEXT')) {
                            // 文字实体的缩放应该转换为字体大小变化
                            const currentFontSize = entity.uiText?.fontSize || 1;
                            const newFontSize = currentFontSize * (op.payload.scale || 1);
                            
                            return {
                                ...baseOperation,
                                type: "EDIT_TEXT",
                                payload: {
                                    newText: entity.uiText?.content || '',
                                    newFontSize: newFontSize,
                                    keepStyle: true
                                }
                            };
                        } else {
                            // 其他实体的正常缩放
                            const scalePayload = {
                                scale: op.payload.scale || 1,
                                dx: op.payload.dx || 0,
                                dy: op.payload.dy || 0
                            };
                            
                            return {
                                ...baseOperation,
                                payload: scalePayload
                            };
                        }
                    
                    case "CREATE_ENTITY":
                        const createPayload: Record<string, any> = {
                            dx: op.payload.dx || 0,
                            dy: op.payload.dy || 0
                        };
                        
                        if (op.payload.entityData) {
                            createPayload.entityData = op.payload.entityData;
                        }
                        
                        if (op.payload.scale !== undefined) {
                            createPayload.scale = op.payload.scale;
                        }
                        
                        return {
                            ...baseOperation,
                            payload: createPayload
                        };

                    case "UPDATE_ARC":
                        return {
                            ...baseOperation,
                            payload: {
                                centerX: op.payload.centerX || 0,
                                centerY: op.payload.centerY || 0,
                                radius: op.payload.radius || 1,
                                startAngle: op.payload.startAngle || 0,
                                endAngle: op.payload.endAngle || 90
                            }
                        };

                     case "DELETE_ENTITY":  // 添加 DELETE_ENTITY 的处理
                        return {
                            ...baseOperation,
                            payload: {
                                // 如果有保存的实体数据，可以发送到服务器
                                ...(op.payload.deletedEntityData && {
                                    deletedEntityData: op.payload.deletedEntityData
                                })
                            }
                        };
                    
                    default:
                        // 对于其他类型的操作，直接发送原始payload
                        return {
                            ...baseOperation,
                            payload: op.payload
                        };
                }
            });

            // 构建符合示例格式的请求
            const request = { 
                docId: previewMeta.docId, 
                baseVersion: uiModel.version, 
                operations: formattedOperations 
            };

            const response = await fetch(`${apiBaseUrl}/dwg/apply-operations`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(request)
            });

            if (!response.ok) throw new Error(`保存失败: ${response.status} ${response.statusText}`);
            const result = await response.json();

            if (result.success) {
                setUiModel(prev => prev ? { ...prev, version: result.newVersion } : prev);
                setPreviewMeta(prev => prev ? { ...prev, version: result.newVersion } : null);
                setPendingOperations([]);
                clearHistory();
                message.success("保存成功");
                uiModelRendererRef.current?.render(uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
            } else {
                throw new Error(result.errors?.join(', ') || '保存失败');
            }
            setPendingOperations([]); // 清空原始操作
            message.success(`保存成功，合并了 ${pendingOperations.length - mergedOperations.length} 个缩放操作`);
        } catch (error) {
            console.error('保存操作失败:', error);
            message.error(`保存失败: ${error instanceof Error ? error.message : '未知错误'}`);
        } finally {
            setIsProcessing(false);
        }
    }, [previewMeta, uiModel, pendingOperations, apiBaseUrl, mergeScaleOperations]);

    const handleExportFile = useCallback(async (format: 'dwg' | 'dxf' = 'dxf') => {
        if (!previewMeta?.docId) {
            message.warning("没有可导出的文档");
            return;
        }

        try {
            const response = await fetch(`${apiBaseUrl}/dwg/export`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ docId: previewMeta.docId, targetFormat: format })
            });

            if (!response.ok) throw new Error(`导出失败: ${response.status} ${response.statusText}`);
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${previewMeta.name.replace(/\.[^/.]+$/, "")}_edited.${format}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            message.success("导出成功");
        } catch (error) {
            console.error('导出失败:', error);
            message.error(`导出失败: ${error instanceof Error ? error.message : '未知错误'}`);
        }
    }, [previewMeta, apiBaseUrl]);

    const handleReset = useCallback(() => {
        setFileList([]);
        setPreviewMeta(null);
        setViewerState("idle");
        setUiModel(null);
        setSelectedEntityId(null);
        setSelectedEntityIds([]);
        setPendingOperations([]);
        setMousePosition(null);
        setTextEditModalVisible(false);
        setEditingEntityId(null);
        setEditingTextContent("");
        setCreationState({ mode: 'none', points: [], previewEntity: null, creatingEntityId: null, step: 0, options: {} });
        setClipboardEntities([]);
        setCutEntities([]);
        setIsPasting(false);
        setPastePreviewEntities([]);
        setPastePosition(null);
        setPropertyDrawerVisible(false); // 关闭属性面板
        clearHistory();
        uiModelRendererRef.current?.clear();
        message.info("已重置所有设置");
    }, [clearHistory]);

    const handleNewDrawing = () => {
        setNewDrawingModalVisible(true);
    };

    const handleCreateNewDrawing = () => {
        // 生成一个唯一的文档ID
        const newDocId = `new_drawing_${Date.now()}`;
        
        // 根据模板创建标题
        const drawingName = drawingTemplate.name || '未命名绘图';
        
        // 创建空白的UI Model - 可以添加一个表示画布边界的矩形
        const borderEntity: UiModelEntity = {
            entityId: generateId(),
            type: 'LWPOLYLINE',
            layer: '0',
            visible: true,
            uiGeom: { 
                x: drawingTemplate.size.width / 2, 
                y: drawingTemplate.size.height / 2, 
                scale: 1 
            },
            uiText: null,
            geometryDetails: {
                points: [
                    { x: 0, y: 0 },
                    { x: drawingTemplate.size.width, y: 0 },
                    { x: drawingTemplate.size.width, y: drawingTemplate.size.height },
                    { x: 0, y: drawingTemplate.size.height }
                ],
                isClosed: true
            },
            bounds: {
                left: 0,
                bottom: 0,
                right: drawingTemplate.size.width,
                top: drawingTemplate.size.height
            },
            properties: {
                layer: '0',
                color: '#3b82f6',
                lineWeight: 0.5,
                lineType: 'dashed',
                visible: true,
                locked: true,
                opacity: 0.5
            }
        };
        
        const newUiModel: UiModel = {
            docId: newDocId,
            version: 1,
            entities: [borderEntity]
        };
        
        setUiModel(newUiModel);
        setPreviewMeta({
            name: `${drawingName}.dxf`,
            source: "dxf" as const,
            sizeLabel: "0 B",
            docId: newDocId,
            version: 1
        });
        
        // 清空其他状态
        setSelectedEntityId(null);
        setSelectedEntityIds([]);
        setPendingOperations([]);
        setIsEditingText(false);
        setMousePosition(null);
        setTextEditModalVisible(false);
        setEditingEntityId(null);
        setEditingTextContent("");
        setCreationState({
            mode: 'none',
            points: [],
            previewEntity: null,
            creatingEntityId: null,
            step: 0,
            options: {}
        });
        setClipboardEntities([]);
        setCutEntities([]);
        setIsPasting(false);
        setPastePreviewEntities([]);
        setPastePosition(null);
        clearHistory();
        
        // 设置视图以显示整个画布
        setTimeout(() => {
            if (uiModelRendererRef.current && newUiModel) {
                // 计算合适的缩放比例
                const canvasWidth = viewerContainerRef.current?.clientWidth || 800;
                const canvasHeight = viewerContainerRef.current?.clientHeight || 600;
                const contentWidth = drawingTemplate.size.width * 1.2; // 添加20%边距
                const contentHeight = drawingTemplate.size.height * 1.2;
                
                const scaleX = canvasWidth / contentWidth;
                const scaleY = canvasHeight / contentHeight;
                const scale = Math.min(scaleX, scaleY) * 0.9;
                
                uiModelRendererRef.current.setScale(scale);
                uiModelRendererRef.current.setOffset(
                    -(drawingTemplate.size.width / 2) * scale,
                    -(drawingTemplate.size.height / 2) * scale
                );
                
                uiModelRendererRef.current.safeRender(
                    newUiModel, 
                    [], 
                    gridConfig.enabled, 
                    [], 
                    null, 
                    null
                );
                
                setViewerState("ready");
            }
        }, 100);
        
        setNewDrawingModalVisible(false);
        
        // 重置模板到默认值
        setDrawingTemplate({
            name: '未命名绘图',
            size: { width: 10, height: 10 },
            units: 'mm',
            scale: 1
        });
        
        message.success(`已创建新绘图: ${drawingName}`);
    };

    const handleCancelNewDrawing = () => {
        setNewDrawingModalVisible(false);
        setDrawingTemplate({
            name: '未命名绘图',
            size: { width: 10, height: 10 },
            units: 'mm',
            scale: 1
        });
    };

    // ================= 快捷键处理 =================

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            // 粘贴模式优先
            if (isPasting) {
                switch (event.key) {
                    case 'Escape':
                        handleCancelPaste();
                        event.preventDefault();
                        break;
                    case 'Enter':
                        // 在当前位置粘贴
                        if (pastePosition) {
                            handlePaste(pastePosition.x, pastePosition.y);
                            event.preventDefault();
                        }
                        break;
                }
                return;
            }

            if (creationState.mode !== 'none') {
                switch (event.key) {
                    case 'Escape':
                        cancelCreation();
                        event.preventDefault();
                        break;
                    case 'Enter':
                        if (creationState.mode === 'polyline' && creationState.points.length >= 2) {
                            finishPolyline(false);
                            event.preventDefault();
                        }
                        break;
                    case 'C':
                    case 'c':
                        if (event.ctrlKey && creationState.mode === 'polyline' && creationState.points.length >= 3) {
                            finishPolyline(true);
                            event.preventDefault();
                        }
                        break;
                }
                return;
            }

            if (textEditModalVisible) {
                switch (event.key) {
                    case 'Escape':
                        handleCancelTextEditModal();
                        event.preventDefault();
                        break;
                    case 'Enter':
                        if (event.ctrlKey || event.metaKey) {
                            handleFinishTextEditModal();
                            event.preventDefault();
                        }
                        break;
                }
                return;
            }

            if (event.key === 'Alt' && viewerContainerRef.current) {
                viewerContainerRef.current.style.cursor = 'grab';
            }

            // 处理复制粘贴剪切快捷键
            if (event.ctrlKey || event.metaKey) {
                switch (event.key) {
                    case 'c':
                    case 'C':
                        if (!event.shiftKey) {
                            handleCopy();
                            event.preventDefault();
                        }
                        break;
                    case 'v':
                    case 'V':
                        if (!event.shiftKey) {
                            startPasteMode();
                            event.preventDefault();
                        }
                        break;
                    case 'x':
                    case 'X':
                        if (!event.shiftKey) {
                            handleCut();
                            event.preventDefault();
                        }
                        break;
                    case 'z':
                    case 'Z':
                        if (!event.shiftKey) {
                            handleUndo();
                            event.preventDefault();
                        }
                        break;
                }
            }

            switch (event.key) {
                case 'F':
                    if (uiModelRendererRef.current && uiModel) {
                        uiModelRendererRef.current.fitToView(uiModel);
                        uiModelRendererRef.current.safeRender(uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState);
                    }
                    event.preventDefault();
                    break;
                case 'Escape':
                    if (selectedEntityIds.length > 0) {
                        setSelectedEntityIds([]);
                        handleSelectEntity(null);
                        event.preventDefault();
                    }
                    break;
                case 'Delete':
                    if (selectedEntityIds.length > 0) {
                        handleDeleteSelected();
                        event.preventDefault();
                    }
                    break;
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [creationState, textEditModalVisible, uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, isPasting, pastePosition, cancelCreation, finishPolyline, handleCancelTextEditModal, handleFinishTextEditModal, handleUndo, startCreatingEntity, handleSelectEntity, handleCopy, startPasteMode, handleCut, handleDeleteSelected, handleCancelPaste, handlePaste]);

    // ================= 获取选中实体 =================
    const selectedEntities = useMemo(() => {
        if (!selectedEntityIds.length || !uiModel) return [];
        return uiModel.entities.filter(e => selectedEntityIds.includes(e.entityId));
    }, [selectedEntityIds, uiModel]);

    const primarySelectedEntity = useMemo(() => {
        return selectedEntityId ? uiModel?.entities.find(e => e.entityId === selectedEntityId) : null;
    }, [selectedEntityId, uiModel]);

    // ================= 渲染组件 =================

    const OperationStatus = () => {
        if (!operationStatus.type) return null;
        return (
            <div style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0, 0, 0, 0.7)', color: 'white', padding: '8px 16px', borderRadius: 4, fontSize: 14, zIndex: 100, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Spin size="small" />{operationStatus.message}
            </div>
        );
    };

    // ================= 右键菜单组件 =================
    const ContextMenu = () => {
        if (!contextMenu.visible) return null;

        const menuItems = [
            {
                key: 'properties',
                label: '查看属性',
                icon: <SettingOutlined />,
                disabled: selectedEntityIds.length === 0
            },
            {
                key: 'copy',
                label: '复制 (Ctrl+C)',
                icon: <CopyOutlined />,
                disabled: selectedEntityIds.length === 0
            },
            {
                key: 'paste',
                label: '粘贴 (Ctrl+V)',
                icon: <LinkOutlined />,
                disabled: clipboardEntities.length === 0
            },
            {
                key: 'cut',
                label: '剪切 (Ctrl+X)',
                icon: <ScissorOutlined />,
                disabled: selectedEntityIds.length === 0
            },
            {
                type: 'divider' as const,
            },
            {
                key: 'delete',
                label: '删除 (Del)',
                icon: <DeleteOutlined />,
                danger: true,
                disabled: selectedEntityIds.length === 0
            },
            {
                type: 'divider' as const,
            },
            {
                key: 'layer',
                label: '图层管理',
                icon: <BorderOutlined />
            },
            {
                key: 'block',
                label: '块编辑',
                icon: <BlockOutlined />
            }
        ] as any[];

        const handleMenuClick = (info: { key: string; keyPath: string[]; domEvent: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement> }) => {
            // 阻止事件冒泡
            if (info.domEvent) {
                info.domEvent.preventDefault?.();
                info.domEvent.stopPropagation?.();
            }
            
            handleContextMenuAction(info.key);
        };

        return (
            <>
                {/* 背景遮罩层 */}
                <div 
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        zIndex: 999,
                        background: 'transparent'
                    }}
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        closeContextMenu();
                    }}
                    onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        closeContextMenu();
                    }}
                />
                
                {/* 右键菜单 */}
                <div 
                    style={{
                        position: 'fixed',
                        left: contextMenu.x,
                        top: contextMenu.y,
                        zIndex: 1000,
                        background: '#fff',
                        borderRadius: '6px',
                        boxShadow: '0 3px 6px -4px rgba(0, 0, 0, 0.12), 0 6px 16px 0 rgba(0, 0, 0, 0.08), 0 9px 28px 8px rgba(0, 0, 0, 0.05)',
                        minWidth: 160,
                        border: '1px solid #f0f0f0'
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                    }}
                    onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                    }}
                >
                    <Menu
                        items={menuItems}
                        onClick={handleMenuClick}
                        style={{ border: 'none' }}
                    />
                </div>
            </>
        );
    };

    // ================= 新建画布模态框 =================

    const NewDrawingModal: React.FC<{
        visible: boolean;
        onOk: () => void;
        onCancel: () => void;
        drawingTemplate: DrawingTemplate;
        setDrawingTemplate: (template: DrawingTemplate) => void;
        drawingTemplates: DrawingTemplate[];
        }> = ({ visible, onOk, onCancel, drawingTemplate, setDrawingTemplate, drawingTemplates }) => {
        // 使用本地状态避免触发父组件重新渲染
        const [localTemplate, setLocalTemplate] = useState<DrawingTemplate>(drawingTemplate);
        
        // 当父组件的模板变化时，同步到本地状态
        useEffect(() => {
            setLocalTemplate(drawingTemplate);
        }, [drawingTemplate]);
        
        const handleOk = () => {
            // 将本地状态同步回父组件
            setDrawingTemplate(localTemplate);
            onOk();
        };
        
        const handleCancel = () => {
            // 重置为原始模板
            setLocalTemplate(drawingTemplate);
            onCancel();
        };

        const getPreviewDimensions = () => {
            const maxWidth = 150; // 预览区域最大宽度
            const maxHeight = 100; // 预览区域最大高度
            const width = localTemplate.size.width;
            const height = localTemplate.size.height;
            
            if (width <= 0 || height <= 0) {
            return { previewWidth: maxWidth, previewHeight: maxHeight };
            }
            
            const aspectRatio = width / height;
            
            let previewWidth, previewHeight;
            
            if (aspectRatio > maxWidth / maxHeight) {
            // 宽图，宽度受限
            previewWidth = maxWidth;
            previewHeight = maxWidth / aspectRatio;
            } else {
            // 高图或方图，高度受限
            previewHeight = maxHeight;
            previewWidth = maxHeight * aspectRatio;
            }
            
            // 确保最小尺寸
            previewWidth = Math.max(previewWidth, 50);
            previewHeight = Math.max(previewHeight, 30);
            
            return { previewWidth, previewHeight };
        };

        const { previewWidth, previewHeight } = getPreviewDimensions();

        return (
            <Modal
            title="新建绘图"
            open={visible}
            onOk={handleOk}
            onCancel={handleCancel}
            okText="创建"
            cancelText="取消"
            width={500}
            style={{ top: 20 }}
            destroyOnClose={false}
            maskClosable={false}
            bodyStyle={{
                maxHeight: 'calc(100vh - 200px)',
                overflowY: 'auto',
                padding: '12px 16px'
            }}
            >
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <div>
                <Text strong style={{ fontSize: 13 }}>选择模板</Text>
                <Select
                    style={{ width: '100%', marginTop: 6 }}
                    size="small"
                    value={localTemplate.name}
                    onChange={(value) => {
                    const selected = drawingTemplates.find(t => t.name === value);
                    if (selected) {
                        setLocalTemplate(selected);
                    }
                    }}
                >
                    {drawingTemplates.map(template => (
                    <Select.Option key={template.name} value={template.name}>
                        {template.name} ({template.size.width}x{template.size.height} {template.units})
                    </Select.Option>
                    ))}
                </Select>
                </div>
                
                <Row gutter={12}>
                <Col span={12}>
                    <div>
                    <Text strong style={{ fontSize: 13 }}>宽度</Text>
                    <InputNumber
                        style={{ width: '100%', marginTop: 6 }}
                        size="small"
                        value={localTemplate.size.width}
                        min={1}
                        max={10000}
                        onChange={(value) => {
                        const newValue = value || 1;
                        setLocalTemplate(prev => ({
                            ...prev,
                            name: 'Custom',
                            size: { ...prev.size, width: newValue }
                        }));
                        }}
                        addonAfter={localTemplate.units}
                    />
                    </div>
                </Col>
                <Col span={12}>
                    <div>
                    <Text strong style={{ fontSize: 13 }}>高度</Text>
                    <InputNumber
                        style={{ width: '100%', marginTop: 6 }}
                        size="small"
                        value={localTemplate.size.height}
                        min={1}
                        max={10000}
                        onChange={(value) => {
                        const newValue = value || 1;
                        setLocalTemplate(prev => ({
                            ...prev,
                            name: 'Custom',
                            size: { ...prev.size, height: newValue }
                        }));
                        }}
                        addonAfter={localTemplate.units}
                    />
                    </div>
                </Col>
                </Row>
                
                <div>
                <Text strong style={{ fontSize: 13, marginBottom: 6, display: 'block' }}>绘图单位</Text>
                <Radio.Group
                    size="small"
                    value={localTemplate.units}
                    onChange={(e) => {
                    setLocalTemplate(prev => ({
                        ...prev,
                        units: e.target.value
                    }));
                    }}
                >
                    <Radio.Button value="mm">mm</Radio.Button>
                    <Radio.Button value="cm">cm</Radio.Button>
                    <Radio.Button value="m">m</Radio.Button>
                    <Radio.Button value="inch">inch</Radio.Button>
                    <Radio.Button value="ft">ft</Radio.Button>
                </Radio.Group>
                </div>
                
                <div>
                <Text strong style={{ fontSize: 13 }}>绘图比例</Text>
                <Select
                    style={{ width: '100%', marginTop: 6 }}
                    size="small"
                    value={localTemplate.scale}
                    onChange={(value) => {
                    setLocalTemplate(prev => ({
                        ...prev,
                        scale: value
                    }));
                    }}
                >
                    <Select.Option value={0.1}>1:10</Select.Option>
                    <Select.Option value={0.2}>1:5</Select.Option>
                    <Select.Option value={0.25}>1:4</Select.Option>
                    <Select.Option value={0.5}>1:2</Select.Option>
                    <Select.Option value={1}>1:1</Select.Option>
                    <Select.Option value={2}>2:1</Select.Option>
                    <Select.Option value={5}>5:1</Select.Option>
                    <Select.Option value={10}>10:1</Select.Option>
                </Select>
                </div>
                
                <div>
                <Text strong style={{ fontSize: 13 }}>绘图名称</Text>
                <Input
                    style={{ width: '100%', marginTop: 6 }}
                    size="small"
                    value={localTemplate.name}
                    onChange={(e) => {
                    setLocalTemplate(prev => ({
                        ...prev,
                        name: e.target.value
                    }));
                    }}
                    placeholder="输入绘图名称"
                />
                </div>
                
                <Card size="small" title="预览" bodyStyle={{ padding: 8 }}>
                <div style={{ 
                    border: '1px solid #d9d9d9', 
                    padding: '8px',
                    textAlign: 'center',
                    background: 'linear-gradient(45deg, #f0f0f0 25%, transparent 25%), linear-gradient(-45deg, #f0f0f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f0f0f0 75%), linear-gradient(-45deg, transparent 75%, #f0f0f0 75%)',
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                    minHeight: '120px', // 保持最小高度
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}>
                    <div 
                    style={{
                        width: `${previewWidth}px`, // 动态宽度
                        height: `${previewHeight}px`, // 动态高度
                        margin: '0 auto',
                        border: '2px solid #1890ff',
                        background: 'rgba(24, 144, 255, 0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative',
                        transition: 'all 0.3s ease' // 添加过渡动画
                    }}
                    >
                    {/* 添加中心点标记 */}
                    <div style={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        width: '4px',
                        height: '4px',
                        borderRadius: '50%',
                        background: '#1890ff',
                        opacity: 0.7
                    }} />
                    
                    {/* 宽高比指示器 */}
                    <div style={{
                        position: 'absolute',
                        bottom: 4,
                        right: 4,
                        fontSize: 10,
                        color: '#666',
                        background: 'rgba(255, 255, 255, 0.9)',
                        padding: '1px 4px',
                        borderRadius: 2,
                        zIndex: 2
                    }}>
                        {localTemplate.size.width}:{localTemplate.size.height}
                    </div>
                    </div>
                </div>
                </Card>
            </Space>
            </Modal>
        );
    };

    // ================= 属性面板组件（改为抽屉形式） =================
    const PropertyPanel = () => {
        const selectedCount = selectedEntityIds.length;
        const primaryEntity = primarySelectedEntity;
        
        // 添加状态来管理编辑的属性和几何值
        const [localEditingProperties, setLocalEditingProperties] = useState<EntityProperties | null>(null);
        const [localEditingGeometry, setLocalEditingGeometry] = useState<Record<string, number>>({});
        const [isDirty, setIsDirty] = useState(false);
        
        // 文字相关状态
        const [textContent, setTextContent] = useState("");
        const [textFontSize, setTextFontSize] = useState(1);
        
        // 获取实体的原始几何信息（不包含编辑值）
        const getRawEntityGeometryInfo = useCallback((entity: UiModelEntity | null) => {
            const info: { label: string; value: string | number; key: string; editable: boolean }[] = [];
        
            if (!entity) return info;
            
            switch (entity.type) {
                case 'LINE':
                    const linePoints = uiModelRendererRef.current?.getLineActualPoints(entity);
                    if (linePoints) {
                        info.push(
                            { 
                                label: '起点X', 
                                value: linePoints.start.x, 
                                key: 'startX', 
                                editable: true 
                            },
                            { 
                                label: '起点Y', 
                                value: linePoints.start.y, 
                                key: 'startY', 
                                editable: true 
                            },
                            { 
                                label: '终点X', 
                                value: linePoints.end.x, 
                                key: 'endX', 
                                editable: true 
                            },
                            { 
                                label: '终点Y', 
                                value: linePoints.end.y, 
                                key: 'endY', 
                                editable: true 
                            },
                            { 
                                label: '长度', 
                                value: Math.sqrt(
                                    Math.pow(linePoints.end.x - linePoints.start.x, 2) + 
                                    Math.pow(linePoints.end.y - linePoints.start.y, 2)
                                ).toFixed(2),
                                key: 'length',
                                editable: false
                            }
                        );
                    }
                    break;
                    
                case 'CIRCLE':
                    const radius = (entity.geometryDetails?.radius || 1) * (entity.uiGeom.scale || 1);
                    info.push(
                        { 
                            label: '圆心X', 
                            value: entity.uiGeom.x, 
                            key: 'centerX', 
                            editable: true 
                        },
                        { 
                            label: '圆心Y', 
                            value: entity.uiGeom.y, 
                            key: 'centerY', 
                            editable: true 
                        },
                        { 
                            label: '半径', 
                            value: radius, 
                            key: 'radius', 
                            editable: true 
                        }
                    );
                    break;
                    
                case 'ARC':
                    const arcRadius = (entity.geometryDetails?.radius || 1) * (entity.uiGeom.scale || 1);
                    const startAngle = entity.geometryDetails?.startAngle || 0;
                    const endAngle = entity.geometryDetails?.endAngle || 90;
                    info.push(
                        { 
                            label: '圆心X', 
                            value: entity.uiGeom.x, 
                            key: 'centerX', 
                            editable: true 
                        },
                        { 
                            label: '圆心Y', 
                            value: entity.uiGeom.y, 
                            key: 'centerY', 
                            editable: true 
                        },
                        { 
                            label: '半径', 
                            value: arcRadius, 
                            key: 'radius', 
                            editable: true 
                        },
                        { 
                            label: '起始角', 
                            value: startAngle, 
                            key: 'startAngle', 
                            editable: true 
                        },
                        { 
                            label: '结束角', 
                            value: endAngle, 
                            key: 'endAngle', 
                            editable: true 
                        }
                    );
                    break;
                    
                case 'LWPOLYLINE':
                    const points = entity.geometryDetails?.points;
                    if (points && points.length > 0) {
                        info.push(
                            { label: '顶点数', value: points.length, key: 'pointCount', editable: false },
                            { label: '闭合', value: entity.geometryDetails?.isClosed ? '是' : '否', key: 'isClosed', editable: false }
                        );
                    }
                    break;
                    
                case 'TEXT':
                case 'MTEXT':
                    if (entity.uiText) {
                        info.push(
                            { 
                                label: '位置X', 
                                value: entity.uiGeom.x, 
                                key: 'x', 
                                editable: true 
                            },
                            { 
                                label: '位置Y', 
                                value: entity.uiGeom.y, 
                                key: 'y', 
                                editable: true 
                            }
                        );
                    }
                    break;
                    
                case 'POINT':
                    info.push(
                        { 
                            label: 'X坐标', 
                            value: entity.uiGeom.x, 
                            key: 'x', 
                            editable: true 
                        },
                        { 
                            label: 'Y坐标', 
                            value: entity.uiGeom.y, 
                            key: 'y', 
                            editable: true 
                        }
                    );
                    break;
            }
            
            return info;
        }, []);
        
        // 初始化编辑状态
        useEffect(() => {
            if (primaryEntity) {
                // 初始化属性编辑状态
                setLocalEditingProperties(primaryEntity.properties || {});
                
                // 初始化几何编辑状态 - 直接从实体获取原始值
                const geometryInfo = getRawEntityGeometryInfo(primaryEntity);
                const geometryValues: Record<string, number> = {};
                geometryInfo.forEach(item => {
                    if (item.editable) {
                        // 确保是数值
                        const numValue = typeof item.value === 'number' ? item.value : parseFloat(item.value as string);
                        if (!isNaN(numValue)) {
                            geometryValues[item.key] = numValue;
                        }
                    }
                });
                setLocalEditingGeometry(geometryValues);
                
                // 初始化文字内容（如果是文字实体）
                if ((primaryEntity.type === 'TEXT' || primaryEntity.type === 'MTEXT') && primaryEntity.uiText) {
                    setTextContent(primaryEntity.uiText.content || "");
                    setTextFontSize(primaryEntity.uiText.fontSize || 1);
                }
                
                setIsDirty(false);
            } else {
                // 如果没有实体，清空状态
                setLocalEditingProperties(null);
                setLocalEditingGeometry({});
                setTextContent("");
                setTextFontSize(1);
                setIsDirty(false);
            }
        }, [primaryEntity?.entityId, getRawEntityGeometryInfo]);
        
        // 获取当前显示的几何信息（包含编辑值）
        const getCurrentGeometryInfo = useCallback(() => {
            const info: { label: string; value: string | number; key: string; editable: boolean }[] = [];
        
            if (!primaryEntity) return info;
            
            // 获取原始几何信息
            const rawInfo = getRawEntityGeometryInfo(primaryEntity);
            
            // 用编辑值覆盖原始值
            return rawInfo.map(item => {
                if (item.editable && localEditingGeometry[item.key] !== undefined) {
                    // 如果该属性有编辑值，使用编辑值
                    return {
                        ...item,
                        value: localEditingGeometry[item.key]
                    };
                }
                return item;
            });
        }, [primaryEntity, localEditingGeometry, getRawEntityGeometryInfo]);
        
        // 处理属性值变化
        const handlePropertyValueChange = useCallback((key: keyof EntityProperties, value: any) => {
            setLocalEditingProperties(prev => ({
                ...prev || {},
                [key]: value
            }));
            setIsDirty(true);
        }, []);
        
        // 处理几何值变化
        const handleGeometryValueChange = useCallback((key: string, value: number) => {
            setLocalEditingGeometry(prev => {
                const newGeometry = {
                    ...prev,
                    [key]: value
                };
                setIsDirty(true);
                return newGeometry;
            });
        }, []);
        
        // 处理文字内容变化
        const handleTextContentChange = useCallback((value: string) => {
            setTextContent(value);
            setIsDirty(true);
        }, []);
        
        // 处理文字大小变化
        const handleTextFontSizeChange = useCallback((value: number) => {
            setTextFontSize(value);
            setIsDirty(true);
        }, []);
        
        // 保存属性修改
        const handleSaveProperties = useCallback(() => {
            if (!uiModel || !primaryEntity) {
                setPropertyDrawerVisible(false);
                return;
            }
            
            const previousState = JSON.parse(JSON.stringify(uiModel));
            
            const isTextEntity = primaryEntity.type === 'TEXT' || primaryEntity.type === 'MTEXT';
            const isNewEntity = pendingOperations.some(op => 
                op.entityId === primaryEntity.entityId && op.type === "CREATE_ENTITY"
            );
            
            // 对于文字实体，统一使用 EDIT_TEXT 操作，包含所有修改
            if (isTextEntity) {
                const editOperation: EditOperation = {
                    opId: generateId(),
                    type: "EDIT_TEXT",
                    entityId: primaryEntity.entityId,
                    payload: {
                        newText: textContent !== undefined ? textContent : primaryEntity.uiText?.content || "",
                        newFontSize: textFontSize !== undefined ? textFontSize : primaryEntity.uiText?.fontSize || 1,
                        positionX: localEditingGeometry.x !== undefined ? localEditingGeometry.x : primaryEntity.uiGeom.x,
                        positionY: localEditingGeometry.y !== undefined ? localEditingGeometry.y : primaryEntity.uiGeom.y,
                        properties: localEditingProperties ? {
                            layer: localEditingProperties?.layer || primaryEntity.properties?.layer || '0',
                            color: localEditingProperties?.color || primaryEntity.properties?.color || ENTITY_COLOR,
                            lineWeight: localEditingProperties?.lineWeight || primaryEntity.properties?.lineWeight || 1,
                            lineType: localEditingProperties?.lineType || primaryEntity.properties?.lineType || 'solid',
                            visible: localEditingProperties?.visible !== false,
                            locked: localEditingProperties?.locked || false,
                            opacity: localEditingProperties?.opacity || 1
                        } : undefined,
                        keepStyle: true
                    }
                };
                
                // 更新待处理操作
                setPendingOperations(prev => {
                    let updatedOps = [...prev];
                    
                    if (isNewEntity) {
                        // 对于新建实体，更新 CREATE_ENTITY 操作
                        updatedOps = updatedOps.map(op => {
                            if (op.entityId === primaryEntity.entityId && op.type === "CREATE_ENTITY") {
                                const updatedOp = {
                                    ...op,
                                    payload: {
                                        ...op.payload,
                                        entityData: {
                                            ...op.payload.entityData,
                                            uiText: {
                                                content: editOperation.payload.newText,
                                                fontSize: editOperation.payload.newFontSize
                                            },
                                            uiGeom: {
                                                ...op.payload.entityData.uiGeom,
                                                x: editOperation.payload.positionX || op.payload.entityData.uiGeom.x,
                                                y: editOperation.payload.positionY || op.payload.entityData.uiGeom.y
                                            },
                                            properties: editOperation.payload.properties || op.payload.entityData.properties
                                        }
                                    }
                                };
                                return updatedOp;
                            }
                            return op;
                        });
                        
                        // 移除可能的 EDIT_TEXT、UPDATE_PROPERTIES、UPDATE_GEOMETRY 操作
                        updatedOps = updatedOps.filter(op => 
                            !(op.entityId === primaryEntity.entityId && 
                            (op.type === "EDIT_TEXT" || 
                            op.type === "UPDATE_PROPERTIES" ||
                            op.type === "UPDATE_GEOMETRY"))
                        );
                    } else {
                        // 对于已有实体，替换所有相关操作为一个 EDIT_TEXT 操作
                        updatedOps = updatedOps.filter(op => 
                            !(op.entityId === primaryEntity.entityId && 
                            (op.type === "EDIT_TEXT" || 
                            op.type === "UPDATE_PROPERTIES" ||
                            op.type === "UPDATE_GEOMETRY"))
                        );
                        updatedOps.push(editOperation);
                    }
                    return updatedOps;
                });
                
                // 更新UI Model
                setUiModel(prev => {
                    if (!prev) return prev;
                    
                    const newState = {
                        ...prev,
                        entities: prev.entities.map(entity => {
                            if (entity.entityId !== primaryEntity.entityId) return entity;
                            
                            const updatedEntity = {
                                ...entity,
                                uiText: {
                                    content: editOperation.payload.newText,
                                    fontSize: editOperation.payload.newFontSize
                                },
                                uiGeom: {
                                    ...entity.uiGeom,
                                    x: editOperation.payload.positionX || entity.uiGeom.x,
                                    y: editOperation.payload.positionY || entity.uiGeom.y
                                },
                                properties: editOperation.payload.properties || entity.properties,
                                bounds: null
                            };
                            
                            return updatedEntity;
                        })
                    };
                    
                    // 添加到历史记录
                    const historyType = isNewEntity ? 'CREATE' : 'OPERATION';
                    addToHistory(historyType, `更新文字属性`, [editOperation], previousState, newState);
                    
                    // 立即重新渲染
                    setTimeout(() => {
                        if (uiModelRendererRef.current) {
                            uiModelRendererRef.current.safeRender(
                                newState, 
                                [primaryEntity.entityId], 
                                gridConfig.enabled, 
                                alignmentGuides, 
                                selectionBox, 
                                creationState
                            );
                        }
                    }, 50);
                    
                    return newState;
                });
                
                setIsDirty(false);
                setPropertyDrawerVisible(false);
                message.success("文字属性已保存");
                
            } else if (primaryEntity.type === 'ARC') {
                // 处理 ARC 实体
                const arcOperation: EditOperation = {
                    opId: generateId(),
                    type: "UPDATE_ARC",
                    entityId: primaryEntity.entityId,
                    payload: {
                        centerX: localEditingGeometry.centerX !== undefined ? localEditingGeometry.centerX : primaryEntity.uiGeom.x,
                        centerY: localEditingGeometry.centerY !== undefined ? localEditingGeometry.centerY : primaryEntity.uiGeom.y,
                        radius: localEditingGeometry.radius !== undefined ? localEditingGeometry.radius : (primaryEntity.geometryDetails?.radius || 1),
                        startAngle: localEditingGeometry.startAngle !== undefined ? localEditingGeometry.startAngle : (primaryEntity.geometryDetails?.startAngle || 0),
                        endAngle: localEditingGeometry.endAngle !== undefined ? localEditingGeometry.endAngle : (primaryEntity.geometryDetails?.endAngle || 90)
                    }
                };
                
                // 属性操作
                let propertiesOperation: EditOperation | null = null;
                if (localEditingProperties) {
                    propertiesOperation = {
                        opId: generateId(),
                        type: "UPDATE_PROPERTIES",
                        entityId: primaryEntity.entityId,
                        payload: {
                            properties: {
                                layer: localEditingProperties?.layer || primaryEntity.properties?.layer || '0',
                                color: localEditingProperties?.color || primaryEntity.properties?.color || ENTITY_COLOR,
                                lineWeight: localEditingProperties?.lineWeight || primaryEntity.properties?.lineWeight || 1,
                                lineType: localEditingProperties?.lineType || primaryEntity.properties?.lineType || 'solid',
                                visible: localEditingProperties?.visible !== false,
                                locked: localEditingProperties?.locked || false,
                                opacity: localEditingProperties?.opacity || 1
                            }
                        }
                    };
                }
                
                // 更新待处理操作
                setPendingOperations(prev => {
                    let updatedOps = [...prev];
                    
                    if (isNewEntity) {
                        // 对于新建实体，更新 CREATE_ENTITY 操作
                        updatedOps = updatedOps.map(op => {
                            if (op.entityId === primaryEntity.entityId && op.type === "CREATE_ENTITY") {
                                return {
                                    ...op,
                                    payload: {
                                        ...op.payload,
                                        entityData: {
                                            ...op.payload.entityData,
                                            uiGeom: {
                                                ...op.payload.entityData.uiGeom,
                                                x: arcOperation.payload.centerX,
                                                y: arcOperation.payload.centerY
                                            },
                                            geometryDetails: {
                                                ...op.payload.entityData.geometryDetails,
                                                centerX: arcOperation.payload.centerX,
                                                centerY: arcOperation.payload.centerY,
                                                radius: arcOperation.payload.radius,
                                                startAngle: arcOperation.payload.startAngle,
                                                endAngle: arcOperation.payload.endAngle
                                            },
                                            properties: propertiesOperation ? 
                                                propertiesOperation.payload.properties : 
                                                op.payload.entityData.properties
                                        }
                                    }
                                };
                            }
                            return op;
                        });
                        
                        // 移除其他相关操作
                        updatedOps = updatedOps.filter(op => 
                            !(op.entityId === primaryEntity.entityId && 
                            (op.type === "UPDATE_ARC" || 
                            op.type === "UPDATE_PROPERTIES" ||
                            op.type === "UPDATE_GEOMETRY"))
                        );
                    } else {
                        // 对于已有实体，添加新操作
                        updatedOps = updatedOps.filter(op => 
                            !(op.entityId === primaryEntity.entityId && 
                            (op.type === "UPDATE_ARC" || 
                            op.type === "UPDATE_GEOMETRY"))
                        );
                        
                        updatedOps.push(arcOperation);
                        if (propertiesOperation) {
                            updatedOps.push(propertiesOperation);
                        }
                    }
                    
                    return updatedOps;
                });
                
                // 更新UI Model
                setUiModel(prev => {
                    if (!prev) return prev;
                    
                    const newState = {
                        ...prev,
                        entities: prev.entities.map(entity => {
                            if (entity.entityId !== primaryEntity.entityId) return entity;
                            
                            return {
                                ...entity,
                                uiGeom: {
                                    ...entity.uiGeom,
                                    x: arcOperation.payload.centerX,
                                    y: arcOperation.payload.centerY
                                },
                                geometryDetails: {
                                    ...entity.geometryDetails,
                                    centerX: arcOperation.payload.centerX,
                                    centerY: arcOperation.payload.centerY,
                                    radius: arcOperation.payload.radius,
                                    startAngle: arcOperation.payload.startAngle,
                                    endAngle: arcOperation.payload.endAngle
                                },
                                properties: propertiesOperation ? 
                                    propertiesOperation.payload.properties : 
                                    entity.properties,
                                bounds: null
                            };
                        })
                    };
                    
                    // 添加到历史记录
                    const operations = [arcOperation];
                    if (propertiesOperation) operations.push(propertiesOperation);
                    addToHistory(isNewEntity ? 'CREATE' : 'OPERATION', `更新圆弧属性`, operations, previousState, newState);
                    
                    // 重新渲染
                    setTimeout(() => {
                        if (uiModelRendererRef.current) {
                            uiModelRendererRef.current.safeRender(
                                newState, 
                                [primaryEntity.entityId], 
                                gridConfig.enabled, 
                                alignmentGuides, 
                                selectionBox, 
                                creationState
                            );
                        }
                    }, 50);
                    
                    return newState;
                });
                
                setIsDirty(false);
                setPropertyDrawerVisible(false);
                message.success("圆弧属性已保存");
                
            } else {
                // 其他实体类型（LINE, CIRCLE, LWPOLYLINE, POINT等）
                
                // 几何操作
                let geometryOperation: EditOperation | null = null;
                if (Object.keys(localEditingGeometry).length > 0) {
                    geometryOperation = {
                        opId: generateId(),
                        type: "UPDATE_GEOMETRY",
                        entityId: primaryEntity.entityId,
                        payload: { ...localEditingGeometry }
                    };
                }
                
                // 属性操作
                let propertiesOperation: EditOperation | null = null;
                if (localEditingProperties) {
                    propertiesOperation = {
                        opId: generateId(),
                        type: "UPDATE_PROPERTIES",
                        entityId: primaryEntity.entityId,
                        payload: {
                            properties: {
                                layer: localEditingProperties?.layer || primaryEntity.properties?.layer || '0',
                                color: localEditingProperties?.color || primaryEntity.properties?.color || ENTITY_COLOR,
                                lineWeight: localEditingProperties?.lineWeight || primaryEntity.properties?.lineWeight || 1,
                                lineType: localEditingProperties?.lineType || primaryEntity.properties?.lineType || 'solid',
                                visible: localEditingProperties?.visible !== false,
                                locked: localEditingProperties?.locked || false,
                                opacity: localEditingProperties?.opacity || 1
                            }
                        }
                    };
                }
                
                // 更新待处理操作
                setPendingOperations(prev => {
                    let updatedOps = [...prev];
                    
                    if (isNewEntity) {
                        // 对于新建实体，更新 CREATE_ENTITY 操作
                        updatedOps = updatedOps.map(op => {
                            if (op.entityId === primaryEntity.entityId && op.type === "CREATE_ENTITY") {
                                const updatedEntityData = { ...op.payload.entityData };
                                
                                // 合并几何修改
                                if (geometryOperation && Object.keys(localEditingGeometry).length > 0) {
                                    Object.keys(localEditingGeometry).forEach(key => {
                                        if (key in updatedEntityData.geometryDetails) {
                                            updatedEntityData.geometryDetails[key] = localEditingGeometry[key];
                                        }
                                    });
                                    
                                    // 更新中心点（如果需要）
                                    if (primaryEntity.type === 'LINE') {
                                        const startX = localEditingGeometry.startX !== undefined ? localEditingGeometry.startX : 
                                                    (updatedEntityData.geometryDetails?.startX || updatedEntityData.uiGeom.x);
                                        const startY = localEditingGeometry.startY !== undefined ? localEditingGeometry.startY : 
                                                    (updatedEntityData.geometryDetails?.startY || updatedEntityData.uiGeom.y);
                                        const endX = localEditingGeometry.endX !== undefined ? localEditingGeometry.endX : 
                                                (updatedEntityData.geometryDetails?.endX || updatedEntityData.uiGeom.x);
                                        const endY = localEditingGeometry.endY !== undefined ? localEditingGeometry.endY : 
                                                (updatedEntityData.geometryDetails?.endY || updatedEntityData.uiGeom.y);
                                        
                                        updatedEntityData.uiGeom = {
                                            ...updatedEntityData.uiGeom,
                                            x: (startX + endX) / 2,
                                            y: (startY + endY) / 2
                                        };
                                    }
                                }
                                
                                // 合并属性修改
                                if (propertiesOperation) {
                                    updatedEntityData.properties = propertiesOperation.payload.properties;
                                }
                                
                                return {
                                    ...op,
                                    payload: {
                                        ...op.payload,
                                        entityData: updatedEntityData
                                    }
                                };
                            }
                            return op;
                        });
                        
                        // 移除其他相关操作
                        updatedOps = updatedOps.filter(op => 
                            !(op.entityId === primaryEntity.entityId && 
                            (op.type === "UPDATE_GEOMETRY" || 
                            op.type === "UPDATE_PROPERTIES"))
                        );
                    } else {
                        // 对于已有实体，添加新操作
                        if (geometryOperation) {
                            updatedOps = updatedOps.filter(op => 
                                !(op.entityId === primaryEntity.entityId && op.type === "UPDATE_GEOMETRY")
                            );
                            updatedOps.push(geometryOperation);
                        }
                        
                        if (propertiesOperation) {
                            updatedOps = updatedOps.filter(op => 
                                !(op.entityId === primaryEntity.entityId && op.type === "UPDATE_PROPERTIES")
                            );
                            updatedOps.push(propertiesOperation);
                        }
                    }
                    
                    return updatedOps;
                });
                
                // 更新UI Model
                setUiModel(prev => {
                    if (!prev) return prev;
                    
                    const newState = {
                        ...prev,
                        entities: prev.entities.map(entity => {
                            if (entity.entityId !== primaryEntity.entityId) return entity;
                            
                            let updatedEntity = { ...entity };
                            
                            // 更新几何
                            if (Object.keys(localEditingGeometry).length > 0) {
                                Object.keys(localEditingGeometry).forEach(key => {
                                    if (key in entity.geometryDetails) {
                                        if (!updatedEntity.geometryDetails) {
                                            updatedEntity.geometryDetails = {};
                                        }
                                        updatedEntity.geometryDetails[key] = localEditingGeometry[key];
                                    }
                                });
                            }
                            
                            // 更新属性
                            if (localEditingProperties) {
                                updatedEntity.properties = {
                                    ...entity.properties,
                                    ...localEditingProperties
                                };
                            }
                            
                            updatedEntity.bounds = null;
                            return updatedEntity;
                        })
                    };
                    
                    // 添加到历史记录
                    const operations: EditOperation[] = [];
                    if (geometryOperation) operations.push(geometryOperation);
                    if (propertiesOperation) operations.push(propertiesOperation);
                    
                    if (operations.length > 0) {
                        addToHistory(isNewEntity ? 'CREATE' : 'OPERATION', `更新实体属性`, operations, previousState, newState);
                    }
                    
                    // 重新渲染
                    setTimeout(() => {
                        if (uiModelRendererRef.current) {
                            uiModelRendererRef.current.safeRender(
                                newState, 
                                [primaryEntity.entityId], 
                                gridConfig.enabled, 
                                alignmentGuides, 
                                selectionBox, 
                                creationState
                            );
                        }
                    }, 50);
                    
                    return newState;
                });
                
                setIsDirty(false);
                setPropertyDrawerVisible(false);
                message.success("属性已保存");
            }
        }, [uiModel, primaryEntity, localEditingProperties, localEditingGeometry, textContent, textFontSize, addToHistory, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState]);
        
        // 关闭属性面板
        const handleClosePropertyPanel = useCallback(() => {
            setPropertyDrawerVisible(false);
            setLocalEditingProperties(null);
            setLocalEditingGeometry({});
            setTextContent("");
            setTextFontSize(1);
            setIsDirty(false);
        }, []);
        
        const geometryInfo = getCurrentGeometryInfo();
        
        // 检查是否为文字实体
        const isTextEntity = primaryEntity && (primaryEntity.type === 'TEXT' || primaryEntity.type === 'MTEXT');
        
        return (
            <Drawer
                title={
                    <Space>
                        <SettingOutlined />
                        <span>属性编辑器</span>
                        <Tag color={selectedCount > 0 ? "blue" : "default"}>
                            {selectedCount > 0 ? `${selectedCount} 个选中` : "无选中"}
                        </Tag>
                    </Space>
                }
                placement="right"
                onClose={handleClosePropertyPanel}
                open={propertyDrawerVisible}
                width={400}
                styles={{
                    body: {
                        paddingBottom: '80px' // 为底部固定按钮留出空间
                    }
                }}
            >
                {selectedCount === 0 ? (
                    <Empty description="未选择任何实体" />
                ) : selectedCount > 1 ? (
                    <div>
                        <Alert
                            message={`已选择 ${selectedCount} 个实体`}
                            description="请选择单个实体以编辑详细属性"
                            type="info"
                            showIcon
                        />
                        <Divider />
                        <Card size="small" title="批量操作" style={{ marginTop: 16 }}>
                            <Space direction="vertical" style={{ width: '100%' }}>
                                <Text>选择的操作将应用到所有 {selectedCount} 个实体</Text>
                                <Button 
                                    type="primary" 
                                    onClick={() => {
                                        // 这里可以添加批量修改属性的逻辑
                                        showFeaturePending('批量属性编辑');
                                    }}
                                    block
                                >
                                    批量修改属性
                                </Button>
                            </Space>
                        </Card>
                    </div>
                ) : primaryEntity ? (
                    <div>
                        <Card size="small" title="实体信息" style={{ marginBottom: 16 }}>
                            <Space direction="vertical" style={{ width: '100%' }}>
                                <Row>
                                    <Col span={12}><Text strong>ID:</Text></Col>
                                    <Col span={12}>
                                        <Tag color="green">
                                            {primaryEntity.entityId}
                                        </Tag>
                                    </Col>
                                </Row>
                                <Row>
                                    <Col span={12}><Text strong>类型:</Text></Col>
                                    <Col span={12}>
                                        <Tag color="blue">{primaryEntity.type}</Tag>
                                    </Col>
                                </Row>
                                <Row>
                                    <Col span={12}><Text strong>图层:</Text></Col>
                                    <Col span={12}>
                                        <Tag>{primaryEntity.layer}</Tag>
                                    </Col>
                                </Row>
                                <Row>
                                    <Col span={12}><Text strong>可见性:</Text></Col>
                                    <Col span={12}>
                                        <Tag color={primaryEntity.visible ? "green" : "red"}>
                                            {primaryEntity.visible ? "可见" : "隐藏"}
                                        </Tag>
                                    </Col>
                                </Row>
                            </Space>
                        </Card>
                        
                        {/* 文字内容编辑（仅针对文字实体） */}
                        {isTextEntity && primaryEntity.uiText && (
                            <Card size="small" title="文字内容" style={{ marginBottom: 16 }}>
                                <Space direction="vertical" style={{ width: '100%' }}>
                                    <div>
                                        <Text strong>文字内容:</Text>
                                        <Input.TextArea
                                            value={textContent}
                                            onChange={(e) => handleTextContentChange(e.target.value)}
                                            style={{ width: '100%', marginTop: 8 }}
                                            rows={3}
                                            placeholder="输入文字内容"
                                        />
                                    </div>
                                    <Row align="middle" gutter={8}>
                                        <Col span={12}>
                                            <Text strong>字体大小:</Text>
                                        </Col>
                                        <Col span={12}>
                                            <InputNumber
                                                value={textFontSize}
                                                onChange={(value) => handleTextFontSizeChange(value || 1)}
                                                style={{ width: '100%' }}
                                                min={0.1}
                                                max={100}
                                                step={0.1}
                                                precision={1}
                                            />
                                        </Col>
                                    </Row>
                                </Space>
                            </Card>
                        )}
                        
                        <Card size="small" title="几何属性" style={{ marginBottom: 16 }}>
                            <Space direction="vertical" style={{ width: '100%' }}>
                                {geometryInfo.map((item, index) => (
                                    <Row key={index} align="middle" gutter={8}>
                                        <Col span={10}>
                                            <Text strong>{item.label}:</Text>
                                        </Col>
                                        <Col span={14}>
                                            {item.editable ? (
                                                <InputNumber
                                                    value={item.value as number}
                                                    onChange={(value) => handleGeometryValueChange(item.key, value || 0)}
                                                    style={{ width: '100%' }}
                                                    precision={2}
                                                    step={item.key.includes('Angle') ? 1 : 0.1}
                                                    addonAfter={item.key.includes('Angle') ? '°' : undefined}
                                                />
                                            ) : (
                                                <Text>{item.value}</Text>
                                            )}
                                        </Col>
                                    </Row>
                                ))}
                            </Space>
                        </Card>
                        
                        <Card size="small" title="显示属性">
                            <Space direction="vertical" style={{ width: '100%' }}>
                                <Row align="middle" gutter={8}>
                                    <Col span={10}>
                                        <Text strong>颜色:</Text>
                                    </Col>
                                    <Col span={14}>
                                        <Input
                                            value={localEditingProperties?.color || ''}
                                            onChange={(e) => handlePropertyValueChange('color', e.target.value)}
                                            style={{ width: '100%' }}
                                            placeholder="#FFFFFF"
                                        />
                                    </Col>
                                </Row>
                                <Row align="middle" gutter={8}>
                                    <Col span={10}>
                                        <Text strong>线宽:</Text>
                                    </Col>
                                    <Col span={14}>
                                        <InputNumber
                                            value={localEditingProperties?.lineWeight || 1}
                                            onChange={(value) => handlePropertyValueChange('lineWeight', value || 1)}
                                            style={{ width: '100%' }}
                                            min={0.1}
                                            max={10}
                                            step={0.1}
                                        />
                                    </Col>
                                </Row>
                                <Row align="middle" gutter={8}>
                                    <Col span={10}>
                                        <Text strong>线型:</Text>
                                    </Col>
                                    <Col span={14}>
                                        <Select
                                            value={localEditingProperties?.lineType || 'solid'}
                                            onChange={(value) => handlePropertyValueChange('lineType', value)}
                                            style={{ width: '100%' }}
                                        >
                                            <Select.Option value="solid">实线</Select.Option>
                                            <Select.Option value="dashed">虚线</Select.Option>
                                            <Select.Option value="dotted">点线</Select.Option>
                                            <Select.Option value="dash-dot">点划线</Select.Option>
                                        </Select>
                                    </Col>
                                </Row>
                                <Row align="middle" gutter={8}>
                                    <Col span={10}>
                                        <Text strong>透明度:</Text>
                                    </Col>
                                    <Col span={14}>
                                        <Slider
                                            value={Math.round((localEditingProperties?.opacity || 1) * 100)}
                                            onChange={(value) => handlePropertyValueChange('opacity', value / 100)}
                                            min={0}
                                            max={100}
                                            step={5}
                                        />
                                    </Col>
                                </Row>
                            </Space>
                        </Card>
                    </div>
                ) : null}
                
                {/* 底部固定按钮 */}
                <div style={{
                    position: 'fixed',
                    bottom: 0,
                    right: 0,
                    width: '400px',
                    backgroundColor: '#fff',
                    borderTop: '1px solid #f0f0f0',
                    padding: '16px 24px',
                    zIndex: 1000,
                    boxShadow: '0 -2px 8px rgba(0, 0, 0, 0.1)',
                    display: 'flex',
                    justifyContent: 'space-between'
                }}>
                    <Button onClick={handleClosePropertyPanel}>取消</Button>
                    <Button 
                        type="primary" 
                        onClick={handleSaveProperties}
                        disabled={!isDirty && 
                            Object.keys(localEditingGeometry).length === 0 && 
                            (!isTextEntity || (primaryEntity?.uiText?.content === textContent && 
                            Math.abs((primaryEntity.uiText?.fontSize || 1) - textFontSize) < 0.01))}
                    >
                        保存
                    </Button>
                </div>
            </Drawer>
        );
    };

    // ================= 主界面 =================

    return (
        <Layout style={{ height: '100vh', overflow: 'hidden' }}>
            <Header style={{ background: '#fff', padding: '0 16px', borderBottom: '1px solid #f0f0f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Space>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><ToolOutlined style={{ fontSize: 20, color: '#1890ff' }} /><Text strong style={{ fontSize: 16 }}>CAD Viewer</Text></div>
                    <Divider type="vertical" />
                    <Dropdown menu={{
                        items: [
                            { key: 'open', label: '新建', icon: <FileAddOutlined />, onClick: handleNewDrawing },
                            { key: 'open', label: '打开', icon: <FolderOpenOutlined />, onClick: handleFileSelect },
                            { key: 'save', label: '保存', icon: <SaveOutlined />, onClick: handleSaveOperations, disabled: pendingOperations.length === 0 },
                            { type: 'divider' },
                            { key: 'copy', label: '复制 (Ctrl+C)', icon: <CopyOutlined />, onClick: handleCopy, disabled: selectedEntityIds.length === 0 },
                            { key: 'paste', label: '粘贴 (Ctrl+V)', icon: <LinkOutlined />, onClick: startPasteMode, disabled: clipboardEntities.length === 0 },
                            { key: 'cut', label: '剪切 (Ctrl+X)', icon: <ScissorOutlined />, onClick: handleCut, disabled: selectedEntityIds.length === 0 },
                            { type: 'divider' },
                            { key: 'export', label: '导出DXF', icon: <CloudDownloadOutlined />, onClick: () => handleExportFile('dxf') },
                            { key: 'export-dwg', label: '导出DWG', icon: <DownloadOutlined />, onClick: () => handleExportFile('dwg') },
                            { type: 'divider' },
                            { key: 'reset', label: '重置', icon: <ReloadOutlined />, onClick: handleReset },
                        ]
                    }}><Button type="text" style={{ height: 40 }}><Space><FileOutlined /><span>文件</span></Space></Button></Dropdown>
                    <Dropdown menu={{
                        items: [
                            { key: 'zoom-in', label: '放大', icon: <ZoomInOutlined />, onClick: () => { uiModelRendererRef.current?.setScale(uiModelRendererRef.current.getScale() * 1.2); uiModelRendererRef.current?.safeRender(uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState); } },
                            { key: 'zoom-out', label: '缩小', icon: <ZoomOutOutlined />, onClick: () => { uiModelRendererRef.current?.setScale(uiModelRendererRef.current.getScale() * 0.8); uiModelRendererRef.current?.safeRender(uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState); } },
                            { key: 'zoom-all', label: '全部显示', icon: <ArrowsAltOutlined />, onClick: () => { uiModelRendererRef.current && uiModel && (uiModelRendererRef.current.fitToView(uiModel), uiModelRendererRef.current.safeRender(uiModel, selectedEntityIds, gridConfig.enabled, alignmentGuides, selectionBox, creationState)); } },
                            { type: 'divider' },
                            { key: 'grid', label: '网格', icon: <AppstoreOutlined />, onClick: () => setGridConfig(prev => ({ ...prev, enabled: !prev.enabled })) },
                        ]
                    }}><Button type="text" style={{ height: 40 }}><Space><EyeOutlined /><span>视图</span></Space></Button></Dropdown>
                    <Dropdown menu={{
                        items: [
                            { key: 'measure', label: '测量', icon: <CalculatorOutlined />, onClick: () => showFeaturePending('测量') },
                            { key: 'query', label: '查询', icon: <SearchOutlined />, onClick: () => showFeaturePending('查询') },
                            { type: 'divider' },
                            { key: 'block', label: '块', icon: <BlockOutlined />, onClick: () => showFeaturePending('块编辑器') },
                        ]
                    }}><Button type="text" style={{ height: 40 }}><Space><ToolOutlined /><span>工具</span></Space></Button></Dropdown>
                </Space>
                <Space>
                    <Button type="text" icon={<QuestionCircleOutlined />} onClick={() => showFeaturePending('帮助')} title="帮助" />
                </Space>
            </Header>

            <Layout>
                <Sider width={60} style={{ background: '#fff', borderRight: '1px solid #f0f0f0', overflow: 'auto' }} collapsed={leftPanelCollapsed} onCollapse={setLeftPanelCollapsed} collapsedWidth={0}>
                    <Space direction="vertical" size={0} style={{ width: '100%' }}>
                        <Tooltip title="新建" placement="right"><Button type="text" icon={<FileAddOutlined />} style={{ width: '100%', height: 50 }} onClick={handleNewDrawing} /></Tooltip>
                        <Tooltip title="打开" placement="right"><Button type="text" icon={<FolderOpenOutlined />} style={{ width: '100%', height: 50 }} onClick={handleFileSelect} /></Tooltip>
                        <Tooltip title="保存" placement="right"><Button type="text" icon={<SaveOutlined />} style={{ width: '100%', height: 50 }} onClick={handleSaveOperations} disabled={pendingOperations.length === 0} /></Tooltip>
                        <Divider style={{ margin: '8px 0' }} />
                        <Tooltip title="复制" placement="right"><Button type="text" icon={<CopyOutlined />} style={{ width: '100%', height: 50 }} onClick={handleCopy} disabled={selectedEntityIds.length === 0} /></Tooltip>
                        <Tooltip title="粘贴" placement="right"><Button type="text" icon={<LinkOutlined />} style={{ width: '100%', height: 50 }} onClick={startPasteMode} disabled={clipboardEntities.length === 0} /></Tooltip>
                        <Tooltip title="剪切" placement="right"><Button type="text" icon={<ScissorOutlined />} style={{ width: '100%', height: 50 }} onClick={handleCut} disabled={selectedEntityIds.length === 0} /></Tooltip>
                        <Divider style={{ margin: '8px 0' }} />
                        <Tooltip title="撤销" placement="right"><Button type="text" icon={<UndoOutlined />} style={{ width: '100%', height: 50 }} onClick={handleUndo} disabled={historyIndex < 0} /></Tooltip>
                        <Divider style={{ margin: '8px 0' }} />
                        <Tooltip title="属性" placement="right"><Button type="text" icon={<SettingOutlined />} style={{ width: '100%', height: 50 }} onClick={(e) => {e.preventDefault();e.stopPropagation();if (!propertyDrawerVisible) {setPropertyDrawerVisible(true);}}} disabled={selectedEntityIds.length === 0} /></Tooltip>
                    </Space>
                </Sider>

                <Layout>
                    <div style={{ background: '#fff', padding: '4px 8px', borderBottom: '1px solid #f0f0f0', display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto' }}>
                        <Segmented value={activeTab} onChange={setActiveTab} options={[{ label: '绘图', value: 'draw' }, { label: '标注', value: 'dimension' }]} size="small" />
                        <Divider type="vertical" />
                        {activeTab === 'draw' && (<Space size={4}>
                            <Tooltip title="直线 (L)"><Button type={creationState.mode === 'line' ? 'primary' : 'text'} icon={<LineOutlined />} size="small" onClick={() => startCreatingEntity('line')} /></Tooltip>
                            <Tooltip title="多段线 (PL)"><Button type={creationState.mode === 'polyline' ? 'primary' : 'text'} icon={<NodeIndexOutlined />} size="small" onClick={() => startCreatingEntity('polyline')} /></Tooltip>
                            <Tooltip title="圆 (C)"><Button type={creationState.mode === 'circle' ? 'primary' : 'text'} icon={<HarmonyOSOutlined />} size="small" onClick={() => startCreatingEntity('circle')} /></Tooltip>
                            <Tooltip title="圆弧 (A)"><Button type={creationState.mode === 'arc' ? 'primary' : 'text'} icon={<RadiusBottomleftOutlined />} size="small" onClick={() => startCreatingEntity('arc')} /></Tooltip>
                            <Tooltip title="点 (PO)"><Button type={creationState.mode === 'point' ? 'primary' : 'text'} icon={<HolderOutlined />} size="small" onClick={() => startCreatingEntity('point')} /></Tooltip>
                            <Tooltip title="文本 (A)"><Button type={creationState.mode === 'text' ? "primary" : "default"} icon={<MediumOutlined />} size="small" onClick={() => startCreatingEntity('text')} /></Tooltip>
                        </Space>)}
                        {activeTab === 'dimension' && (<Space size={4}>
                            <Button type="text" icon={<ColumnWidthOutlined />} size="small" onClick={() => showFeaturePending('线性标注')} />
                            <Button type="text" icon={<ColumnHeightOutlined />} size="small" onClick={() => showFeaturePending('对齐标注')} />
                        </Space>)}
                        <div style={{ flex: 1 }} />
                        <Space size={4}><Tooltip title="网格"><Switch size="small" checked={gridConfig.enabled} onChange={checked => setGridConfig(prev => ({ ...prev, enabled: checked }))} /></Tooltip></Space>
                    </div>

                    <Content style={{ position: 'relative', background: VIEWER_BACKGROUND_COLOR, overflow: 'hidden' }}>
                        <div ref={viewerShellRef} style={{ width: '100%', height: '100%', position: 'relative' }} onClick={handleCanvasClick} onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseLeave} onContextMenu={handleContextMenu}>
                            <div ref={viewerContainerRef} style={{ width: '100%', height: '100%', position: 'relative' }} />
                            {OperationStatus()}
                            {viewerState === "loading" && (<div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", gap: 12, alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.7)" }}><Spin tip="正在加载 CAD 文件..." size="large" /><Text style={{ color: 'white' }}>请稍候...</Text></div>)}
                            {viewerState === "error" && (<div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", gap: 12, alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.7)" }}><Alert type="error" showIcon message="加载失败" /></div>)}
                            {viewerState === "idle" && (<div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", gap: 12, alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.7)" }}><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<Space direction="vertical" size={16} align="center"><Text style={{ color: 'white', fontSize: 18 }}>欢迎使用 CAD 查看器</Text><Text style={{ color: '#ccc' }}>请上传 DWG/DXF 文件开始编辑</Text></Space>} /></div>)}
                            {previewMeta && (
                                <div style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(0, 0, 0, 0.7)', color: 'white', padding: '4px 8px', borderRadius: 4, fontSize: 12, zIndex: 10 }}>
                                    {previewMeta.name} ({previewMeta.sizeLabel})
                                </div>
                            )}
                        </div>
                        
                        {/* 右键菜单 */}
                        <ContextMenu />
                        
                        {/* 属性面板 */}
                        <PropertyPanel />
                        
                        {/* 新建画布模态框 */}
                        <NewDrawingModal
                            visible={newDrawingModalVisible}
                            onOk={handleCreateNewDrawing}
                            onCancel={handleCancelNewDrawing}
                            drawingTemplate={drawingTemplate}
                            setDrawingTemplate={setDrawingTemplate}
                            drawingTemplates={drawingTemplates}
                        />
                        
                        {/* 文字编辑模态框 */}
                        <Modal
                            title={`编辑${editingEntityType === 'TEXT' ? '单行文字' : editingEntityType === 'MTEXT' ? '多行文字' : '文字'}`}
                            open={textEditModalVisible}
                            onOk={handleFinishTextEditModal}
                            onCancel={handleCancelTextEditModal}
                            okText="确定"
                            cancelText="取消"
                            width={600}
                        >
                            <Form form={form} layout="vertical">
                                <Form.Item
                                    name="textContent"
                                    label="文字内容"
                                    rules={[{ required: true, message: '请输入文字内容' }]}
                                    initialValue={editingTextContent}
                                >
                                    {editingEntityType === 'MTEXT' ? (
                                        <Input.TextArea rows={4} placeholder="输入多行文字内容" />
                                    ) : (
                                        <Input placeholder="输入文字内容" />
                                    )}
                                </Form.Item>
                                <Form.Item
                                    name="fontSize"
                                    label="字体大小"
                                    rules={[{ required: true, message: '请输入字体大小' }]}
                                    initialValue={editingFontSize}
                                >
                                    <InputNumber min={0.001} max={1000} step={0.1} style={{ width: '100%' }} />
                                </Form.Item>
                            </Form>
                        </Modal>
                    </Content>
                    <div style={{ background: '#001529', padding: '0 16px', height: 28, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid #003a8c' }}>
                        <Space size={16}>
                            <Text style={{ color: 'white', fontSize: 12 }}>{mousePositionDisplay}</Text>
                            <Divider type="vertical" style={{ background: '#003a8c' }} />
                            <Text style={{ color: 'white', fontSize: 12 }}>选择: {selectedEntityIds.length} 个对象</Text>
                            <Divider type="vertical" style={{ background: '#003a8c' }} />
                            <Text style={{ color: 'white', fontSize: 12 }}>网格: {gridConfig.enabled ? '开' : '关'}</Text>
                            {clipboardEntities.length > 0 && (
                                <>
                                    <Divider type="vertical" style={{ background: '#003a8c' }} />
                                    <Text style={{ color: '#52c41a', fontSize: 12 }}>剪贴板: {clipboardEntities.length} 个实体</Text>
                                </>
                            )}
                            {isPasting && (
                                <>
                                    <Divider type="vertical" style={{ background: '#003a8c' }} />
                                    <Badge status="processing" text={<Text style={{ color: '#52c41a', fontSize: 12 }}>粘贴模式中 (点击放置位置)</Text>} />
                                </>
                            )}
                        </Space>
                        <Space size={16}>
                            {pendingOperations.length > 0 && (<Badge count={pendingOperations.length} size="small" color="orange"><Text style={{ color: 'orange', fontSize: 12 }}>未保存</Text></Badge>)}
                            {creationState.mode !== 'none' && (<Badge status="processing" text={<Text style={{ color: '#52c41a', fontSize: 12 }}>正在创建: {getEntityTypeName(creationState.mode)}</Text>} />)}
                            {uiModel && (<Text style={{ color: '#ccc', fontSize: 12 }}>实体: {uiModel.entities.length} | 版本: {uiModel.version}</Text>)}
                        </Space>
                    </div>
                </Layout>
            </Layout>
        </Layout>
    );
};

export default DxfViewerPage;