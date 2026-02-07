import React from "react";
import { Card, Typography } from "antd";

const { Title, Paragraph } = Typography;

const DrawingReviewPlaceholderPage: React.FC = () => {
    return (
        <Card>
            <Title level={3}>图纸审查（占位页面）</Title>
            <Paragraph>这里将提供审查任务列表、审查详情以及与图纸视图联动的批注能力。</Paragraph>
            <Paragraph>未来会与 Sketcher 或其它图纸预览模块结合，实现问题定位、讨论与审查流程管理。</Paragraph>
        </Card>
    );
};

export default DrawingReviewPlaceholderPage;
