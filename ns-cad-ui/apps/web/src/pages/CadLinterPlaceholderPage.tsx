import React from "react";
import { Card, Typography } from "antd";

const { Title, Paragraph } = Typography;

const CadLinterPlaceholderPage: React.FC = () => {
    return (
        <Card>
            <Title level={3}>CAD Linter（占位页面）</Title>
            <Paragraph>这里将提供 CAD 规范规则配置、检查执行以及结果展示。</Paragraph>
            <Paragraph>
                后续会与 Python 后端 Linter 服务以及前端图纸视图联动，支持一键跳转到问题位置，并与审查流程结合。
            </Paragraph>
        </Card>
    );
};

export default CadLinterPlaceholderPage;
