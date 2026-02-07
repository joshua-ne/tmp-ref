import React, { useMemo, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { Layout, Menu, Button, Tooltip, Typography } from "antd";

const { Sider, Content } = Layout;
const { Text } = Typography;

const RootLayout: React.FC = () => {
    const location = useLocation();
    const pathname = location.pathname;

    const [collapsed, setCollapsed] = useState(false);
    const [pinned, setPinned] = useState(true);

    const selectedKey = useMemo(() => {
        if (pathname.startsWith("/sketcher")) {
            return "sketcher";
        }
        if (pathname.startsWith("/dwg-translation")) {
            return "dwg-translation";
        }
        if (pathname.startsWith("/dwg-converter")) {
            return "dwg-converter";
        }
        if (pathname.startsWith("/drawing-review")) {
            return "drawing-review";
        }
        if (pathname.startsWith("/cad-linter")) {
            return "cad-linter";
        }
        return "home";
    }, [pathname]);

    const handleToggleCollapsed = () => {
        setCollapsed(prev => !prev);
    };

    const handleTogglePinned = () => {
        setPinned(prev => !prev);
    };

    const handleSiderMouseLeave = () => {
        if (!pinned) {
            setCollapsed(true);
        }
    };

    const toggleButtonLeft = collapsed ? 8 : 228;

    return (
        <Layout style={{ minHeight: "100vh" }}>
            <Sider
                width={220}
                collapsedWidth={0}
                theme="light"
                collapsed={collapsed}
                trigger={null}
                onMouseLeave={handleSiderMouseLeave}
                style={{ position: "relative", zIndex: 10 }}
            >
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "8px 12px",
                        borderBottom: "1px solid #f0f0f0"
                    }}
                >
                    <Text strong>NS CAD</Text>
                    <Tooltip title={pinned ? "取消固定侧边栏" : "固定侧边栏"}>
                        <Button
                            type="text"
                            size="small"
                            onClick={handleTogglePinned}
                        >
                            {pinned ? "📌" : "📍"}
                        </Button>
                    </Tooltip>
                </div>
                <Menu
                    mode="inline"
                    selectedKeys={[selectedKey]}
                    items={[
                        {
                            key: "home",
                            label: <Link to="/">平台首页</Link>
                        },
                        {
                            key: "sketcher",
                            label: <Link to="/sketcher">Sketcher</Link>
                        },
                        {
                            key: "dwg-translation",
                            label: <Link to="/dwg-translation">DWG 翻译</Link>
                        },
                        {
                            key: "dwg-converter",
                            label: <Link to="/dwg-converter">DXF 预览（DWG→DXF）</Link>
                        },
                        {
                            key: "drawing-review",
                            label: <Link to="/drawing-review">图纸审查</Link>
                        },
                        {
                            key: "cad-linter",
                            label: <Link to="/cad-linter">CAD Linter</Link>
                        }
                    ]}
                />
            </Sider>
            <Layout>
                <Content style={{ padding: 0, position: "relative" }}>
                    {selectedKey !== "sketcher" && (
                        <div
                            style={{
                                position: "fixed",
                                left: toggleButtonLeft,
                                top: 12,
                                zIndex: 20
                            }}
                        >
                            <Tooltip title={collapsed ? "展开导航" : "收起导航"}>
                                <Button
                                    size="small"
                                    onClick={handleToggleCollapsed}
                                >
                                    {collapsed ? "☰" : "✕"}
                                </Button>
                            </Tooltip>
                        </div>
                    )}
                    <Outlet />
                </Content>
            </Layout>
        </Layout>
    );
};

export default RootLayout;
