import React from "react";
import { Card, Typography } from "antd";

const { Title, Paragraph } = Typography;

const HomePage: React.FC = () => {
    return (
        <Card>
            <Title level={2}>欢迎来到 NS CAD 平台</Title>
            <Paragraph>
                当前为平台化重构的初始版本，这里将作为统一入口，聚合多个 CAD 相关工具模块，并支持后续的扩展和演进。
            </Paragraph>
            <Paragraph>规划中的主要模块包括：</Paragraph>
            <ul>
                <li>Sketcher：草图/约束编辑器（现有功能的演进目标）。</li>
                <li>DXF 预览：支持 DWG → DXF 自动转换与在线查看。</li>
                <li>图纸审查：审查任务、批注与协作。</li>
                <li>CAD Linter：对 CAD 图纸进行规范检查。</li>
            </ul>
            <Paragraph>左侧导航可以切换到各个模块的占位页面，后续会逐步接入实际功能与后端服务。</Paragraph>
        </Card>
    );
};

export default HomePage;
