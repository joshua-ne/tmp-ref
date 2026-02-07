import React from "react";
import { Button, Card, Col, Input, Row, Space, Tabs, Table, Tag, Typography } from "antd";
import type { TabsProps } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { SketchDocument } from "@ns-cad/sketcher-core";
import type {
    ConstraintRow,
    PrimitiveRow,
    SkippedConstraintRow,
    SkippedPrimitiveRow
} from "./SketcherPageTypes";
import type { PropertyValues } from "./SketcherPageTypes";

const { TextArea } = Input;
const { Paragraph, Text } = Typography;

export type SketcherSidePanelProps = {
    document: SketchDocument | null;
    constraintsRows: ConstraintRow[];
    skippedPrimitiveRows: SkippedPrimitiveRow[];
    skippedConstraintRows: SkippedConstraintRow[];
    primitivesRows: PrimitiveRow[];
    jsonInput: string;
    jsonOutput: string;
    activeSideTabKey: string;
    selectedPrimitiveIds: number[];
    highlightPrimitiveIds: number[];
    propertyValues: PropertyValues;
    onChangeSideTab: (key: string) => void;
    onChangeJsonInput: (value: string) => void;
    onLoadFromJson: () => void;
    onPrimitiveRowHover: (id: number | null) => void;
    onPrimitiveRowClick: (id: number, type: string) => void;
    onConstraintRowHover: (row: ConstraintRow | null) => void;
    onConstraintRowClick: (row: ConstraintRow) => void;
    onPropertyNumberChange: (key: keyof PropertyValues, value: number | null) => void;
    onPropertyCheckboxChange: (checked: boolean) => void;
    onApplyProperties: () => void;
};

export const SketcherSidePanel: React.FC<SketcherSidePanelProps> = ({
    document,
    constraintsRows,
    skippedConstraintRows,
    skippedPrimitiveRows,
    primitivesRows,
    jsonInput,
    jsonOutput,
    activeSideTabKey,
    selectedPrimitiveIds,
    highlightPrimitiveIds,
    propertyValues,
    onChangeSideTab,
    onChangeJsonInput,
    onLoadFromJson,
    onPrimitiveRowHover,
    onPrimitiveRowClick,
    onConstraintRowHover,
    onConstraintRowClick,
    onPropertyNumberChange,
    onPropertyCheckboxChange,
    onApplyProperties
}) => {
    const singleSelectedId = selectedPrimitiveIds.length === 1 ? selectedPrimitiveIds[0] : null;

    const primitivesColumns: ColumnsType<PrimitiveRow> = [
        {
            title: "ID",
            dataIndex: "id",
            width: 20
        },
        {
            title: "类型",
            dataIndex: "type",
            width: 60
        },
        {
            title: "参数",
            dataIndex: "paramsPreview"
        },
        {
            title: "构造线",
            dataIndex: "isConstruction",
            width: 60,
            render: (value: boolean) => (value ? <Tag color="blue">是</Tag> : "否")
        }
    ];

    const constraintsColumns: ColumnsType<ConstraintRow> = [
        {
            title: "#",
            dataIndex: "index",
            width: 20
        },
        {
            title: "类型",
            dataIndex: "type",
            width: 120
        },
        {
            title: "引用",
            dataIndex: "refsLabel",
            render: (text: string, row: ConstraintRow) => <span title={row.refsTitle}>{text}</span>
        },
        {
            title: "参数值",
            dataIndex: "valuesPreview",
            render: (text: string, row: ConstraintRow) => <span title={row.valuesTitle}>{text}</span>
        }
    ];

    const skippedPrimitivesColumns: ColumnsType<SkippedPrimitiveRow> = [
        {
            title: "#",
            dataIndex: "oid",
            width: 20
        },
        {
            title: "类型",
            dataIndex: "type",
            width: 120
        },
        {
            title: "原因",
            dataIndex: "reason"
        }
    ];

    const skippedConstraintsColumns: ColumnsType<SkippedConstraintRow> = [
        {
            title: "#",
            dataIndex: "index",
            width: 20
        },
        {
            title: "类型",
            dataIndex: "type",
            width: 100
        },
        {
            title: "引用",
            dataIndex: "refs"
        },
        {
            title: "原因",
            dataIndex: "reason"
        }
    ];

    const sideTabsItems: TabsProps["items"] = [
        {
            key: "json",
            label: "JSON",
            children: (
                <Space direction="vertical" style={{ width: "100%" }} size={4}>
                    <Card size="small" title="输入 JSON" bodyStyle={{ padding: 4 }}>
                        <Space direction="vertical" style={{ width: "100%" }} size={4}>
                            <TextArea
                                id="sketcher-json-input"
                                rows={4}
                                value={jsonInput}
                                onChange={event => onChangeJsonInput(event.target.value)}
                                placeholder="粘贴 CAD JSON 数据..."
                            />
                            <Button type="primary" size="small" onClick={onLoadFromJson}>
                                加载图纸
                            </Button>
                        </Space>
                    </Card>
                    <Card size="small" title="输出 JSON" bodyStyle={{ padding: 4 }}>
                        <TextArea id="sketcher-json-output" rows={4} value={jsonOutput} readOnly />
                    </Card>
                </Space>
            )
        },
        {
            key: "data",
            label: "数据",
            children: (
                <Space direction="vertical" style={{ width: "100%" }} size={4}>
                    <Card size="small" title="几何元素 (Primitives)" bodyStyle={{ padding: 4 }}>
                        <Table<PrimitiveRow>
                            id="sketcher-table-primitives"
                            size="small"
                            style={{ fontSize: 12 }}
                            columns={primitivesColumns}
                            dataSource={primitivesRows}
                            pagination={false}
                            rowClassName={row => {
                                if (selectedPrimitiveIds.includes(row.id)) {
                                    return "sketcher-row-selected";
                                }
                                if (highlightPrimitiveIds.includes(row.id)) {
                                    return "sketcher-row-highlight";
                                }
                                return "";
                            }}
                            onRow={row => ({
                                onClick: () => onPrimitiveRowClick(row.id, row.type),
                                onMouseEnter: () => onPrimitiveRowHover(row.id),
                                onMouseLeave: () => onPrimitiveRowHover(null)
                            })}
                        />
                    </Card>
                    <Card size="small" title="约束条件 (Constraints)" bodyStyle={{ padding: 4 }}>
                        <Table<ConstraintRow>
                            id="sketcher-table-constraints"
                            size="small"
                            style={{ fontSize: 11 }}
                            columns={constraintsColumns}
                            dataSource={constraintsRows}
                            pagination={false}
                            onRow={row => ({
                                onMouseEnter: () => onConstraintRowHover(row),
                                onMouseLeave: () => onConstraintRowHover(null),
                                onClick: () => onConstraintRowClick(row)
                            })}
                        />
                    </Card>
                    <Card size="small" title="跳过的元素" bodyStyle={{ padding: 4 }}>
                        <Table<SkippedPrimitiveRow>
                            id="sketcher-table-skipped-primitives"
                            size="small"
                            style={{ fontSize: 11 }}
                            columns={skippedPrimitivesColumns}
                            dataSource={skippedPrimitiveRows}
                            pagination={false}
                        />
                    </Card>
                    <Card size="small" title="跳过的约束" bodyStyle={{ padding: 4 }}>
                        <Table<SkippedConstraintRow>
                            id="sketcher-table-skipped-constraints"
                            size="small"
                            style={{ fontSize: 11 }}
                            columns={skippedConstraintsColumns}
                            dataSource={skippedConstraintRows}
                            pagination={false}
                        />
                    </Card>
                </Space>
            )
        },
        {
            key: "props",
            label: "属性",
            children: (
                <Card
                    id="sketcher-property-card"
                    size="small"
                    title="编辑元素属性"
                    bodyStyle={{ padding: 12 }}
                >
                    {singleSelectedId == null || !document ? (
                        <Paragraph>
                            {selectedPrimitiveIds.length > 1
                                ? "一次仅支持编辑单个元素，请只保留一个选中。"
                                : "请先在画布或数据表中选中一个元素。"}
                        </Paragraph>
                    ) : (
                        <Space direction="vertical" style={{ width: "100%" }} size={4}>
                            <Row gutter={4}>
                                <Col span={24} className="sketcher-prop-row">
                                    <Text type="secondary">元素类型</Text>
                                    <div className="sketcher-prop-value">
                                        {document?.primitives.find(p => p.id === singleSelectedId)?.type || "未知"}
                                    </div>
                                </Col>
                            </Row>
                            <Row gutter={4}>
                                <Col span={24} className="sketcher-prop-row">
                                    <Text type="secondary">元素 ID</Text>
                                    <div className="sketcher-prop-value">{singleSelectedId}</div>
                                </Col>
                            </Row>
                            <Row gutter={4}>
                                {document && (() => {
                                    const primitive = document.primitives.find(p => p.id === singleSelectedId);
                                    if (!primitive) {
                                        return null;
                                    }
                                    switch (primitive.type) {
                                        case "CIRCLE":
                                            return (
                                                <>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">圆心 X</Text>
                                                        <Input
                                                            id="sketcher-prop-circle-cx"
                                                            type="number"
                                                            value={propertyValues.cx ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "cx",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">圆心 Y</Text>
                                                        <Input
                                                            id="sketcher-prop-circle-cy"
                                                            type="number"
                                                            value={propertyValues.cy ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "cy",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">半径</Text>
                                                        <Input
                                                            id="sketcher-prop-circle-radius"
                                                            type="number"
                                                            value={propertyValues.radius ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "radius",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                </>
                                            );
                                        case "LINE":
                                            return (
                                                <>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">起点 X</Text>
                                                        <Input
                                                            id="sketcher-prop-line-x1"
                                                            type="number"
                                                            value={propertyValues.x1 ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "x1",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">起点 Y</Text>
                                                        <Input
                                                            id="sketcher-prop-line-y1"
                                                            type="number"
                                                            value={propertyValues.y1 ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "y1",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">终点 X</Text>
                                                        <Input
                                                            id="sketcher-prop-line-x2"
                                                            type="number"
                                                            value={propertyValues.x2 ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "x2",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">终点 Y</Text>
                                                        <Input
                                                            id="sketcher-prop-line-y2"
                                                            type="number"
                                                            value={propertyValues.y2 ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "y2",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                </>
                                            );
                                        case "ARC":
                                            return (
                                                <>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">圆心 X</Text>
                                                        <Input
                                                            id="sketcher-prop-arc-cx"
                                                            type="number"
                                                            value={propertyValues.cx ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "cx",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">圆心 Y</Text>
                                                        <Input
                                                            id="sketcher-prop-arc-cy"
                                                            type="number"
                                                            value={propertyValues.cy ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "cy",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">半径</Text>
                                                        <Input
                                                            id="sketcher-prop-arc-radius"
                                                            type="number"
                                                            value={propertyValues.radius ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "radius",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">起始角度</Text>
                                                        <Input
                                                            id="sketcher-prop-arc-startAngle"
                                                            type="number"
                                                            value={propertyValues.startAngle ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "startAngle",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">结束角度</Text>
                                                        <Input
                                                            id="sketcher-prop-arc-endAngle"
                                                            type="number"
                                                            value={propertyValues.endAngle ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "endAngle",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                </>
                                            );
                                        case "POINT":
                                            return (
                                                <>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">X 坐标</Text>
                                                        <Input
                                                            id="sketcher-prop-point-px"
                                                            type="number"
                                                            value={propertyValues.px ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "px",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                    <Col span={12} className="sketcher-prop-row">
                                                        <Text type="secondary">Y 坐标</Text>
                                                        <Input
                                                            id="sketcher-prop-point-py"
                                                            type="number"
                                                            value={propertyValues.py ?? ""}
                                                            onChange={event =>
                                                                onPropertyNumberChange(
                                                                    "py",
                                                                    event.target.value ? Number(event.target.value) : null
                                                                )
                                                            }
                                                        />
                                                    </Col>
                                                </>
                                            );
                                        default:
                                            return null;
                                    }
                                })()}
                            </Row>
                            <Row gutter={4}>
                                <Col span={12} className="sketcher-prop-row">
                                    <div>
                                        <input
                                            id="sketcher-prop-is-construction"
                                            type="checkbox"
                                            checked={Boolean(propertyValues.isConstruction)}
                                            onChange={event => onPropertyCheckboxChange(event.target.checked)}
                                        />
                                        <span style={{ marginLeft: 4 }}>是构造线</span>
                                    </div>
                                </Col>
                            </Row>
                            <Space>
                                <Button id="sketcher-prop-apply" type="primary" size="small" onClick={onApplyProperties}>
                                    应用更改
                                </Button>
                            </Space>
                        </Space>
                    )}

                    
                </Card>
            )
        }
    ];

    return (
        <Tabs
            id="sketcher-side-tabs"
            activeKey={activeSideTabKey}
            onChange={onChangeSideTab}
            size="small"
            items={sideTabsItems}
            style={{ fontSize: 11 }}
        />
    );
};
