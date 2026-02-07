import React from "react";
import { Card, Typography } from "antd";

const { Title, Paragraph } = Typography;

const SketcherPlaceholderPage: React.FC = () => {
    return (
        <Card>
            <Title level={3}>Sketcher（占位页面）</Title>
            <Paragraph>
                这里将接入基于 React 和 TypeScript 重构后的 Sketcher 模块，包含画布、工具栏、属性面板和数据表等完整功能。
            </Paragraph>
            <Paragraph>
                短期内，核心几何和渲染逻辑仍在现有静态版本中运行，后续会逐步抽取到
                <code> @ns-cad/sketcher-core </code>
                并通过 React 组件
                <code> @ns-cad/sketcher-ui </code>
                进行托管。
            </Paragraph>
            <Paragraph>在完成迁移之前，可以继续通过仓库根目录的原有入口访问传统 Sketcher 页面。</Paragraph>
        </Card>
    );
};

export default SketcherPlaceholderPage;
