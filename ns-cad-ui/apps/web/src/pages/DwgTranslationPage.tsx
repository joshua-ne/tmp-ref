import React, { useEffect, useRef, useState } from "react";
import {
    Alert,
    Button,
    Card,
    Descriptions,
    Input,
    Space,
    Typography,
    Upload,
    message,
    Select
} from "antd";
import { InboxOutlined, DownloadOutlined, PlayCircleOutlined, EyeOutlined } from "@ant-design/icons";
import type { UploadChangeParam, UploadFile } from "antd/es/upload/interface";
import type { RcFile } from "antd/es/upload";

type TranslationResult = {
    fileName: string;
    processedEntities: string | null;
    translatedEntities: string | null;
    skippedEntities: string | null;
    dwgVersion: string | null;
    endpoint: string;
};

const { Title, Paragraph, Text } = Typography;
const { Dragger } = Upload;
// const DEFAULT_ENDPOINT = "http://115.175.224.216:11236/translate";
const DEFAULT_ENDPOINT = "http://172.16.2.6:8000/translate";


const TRANSLATION_TIMEOUT_MS = 5 * 60 * 1000;

const getDefaultEndpoint = () => {
    if (import.meta.env.VITE_DWG_TRANSLATION_ENDPOINT) {
        return import.meta.env.VITE_DWG_TRANSLATION_ENDPOINT as string;
    }
    return DEFAULT_ENDPOINT;
};

const DwgTranslationPage: React.FC = () => {
    const [endpoint, setEndpoint] = useState(getDefaultEndpoint);
    const [fileList, setFileList] = useState<UploadFile<RcFile>[]>([]);
    const [isTranslating, setIsTranslating] = useState(false);
    const [lastResult, setLastResult] = useState<TranslationResult | null>(null);
    const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
    const [fontScale, setFontScale] = useState<string>("0.7");
    
    const latestController = useRef<AbortController | null>(null);

    useEffect(() => {
        return () => {
            if (downloadUrl) {
                URL.revokeObjectURL(downloadUrl);
            }
        };
    }, [downloadUrl]);

    useEffect(() => {
        return () => {
            if (latestController.current) {
                latestController.current.abort();
            }
        };
    }, []);

    const handleUploadChange = (info: UploadChangeParam<UploadFile<RcFile>>) => {
        setFileList(info.fileList.slice(-1));
    };

    // [核心修改] 使用 sessionStorage 传递数据，URL 只留一个 key
    const handlePreview = () => {
        if (!downloadUrl || !lastResult) {
            message.warning("请先完成翻译");
            return;
        }

        // 1. 生成唯一 Key
        const storageKey = `preview_${Date.now()}`;

        // 2. 存入数据 (隐藏在 Storage 中，模拟 POST Body)
        sessionStorage.setItem(storageKey, JSON.stringify({
            fileUrl: downloadUrl,
            fileName: lastResult.fileName
        }));

        // 3. 打开新窗口，URL 极其简洁
        window.open(`/dwg-converter?key=${storageKey}`, "_blank");
    };

    const handleTranslate = async () => {
        if (!endpoint.trim()) {
            message.warning("请先配置翻译接口地址");
            return;
        }

        const selected = fileList[0]?.originFileObj;
        if (!selected) {
            message.warning("请先选择一个 DWG 文件");
            return;
        }

        const formData = new FormData();
        formData.append("file", selected);
        formData.append("font_scale", fontScale);

        setIsTranslating(true);
        if (latestController.current) {
            latestController.current.abort();
        }
        const controller = new AbortController();
        latestController.current = controller;
        const timeoutId = window.setTimeout(() => controller.abort(), TRANSLATION_TIMEOUT_MS);
        message.loading({
            content: "正在提交翻译任务...",
            key: "dwg-translation"
        });

        try {
            const response = await fetch(endpoint, {
                method: "POST",
                body: formData,
                signal: controller.signal
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(errorText || "翻译接口返回异常");
            }

            const blob = await response.blob();

            // 强制文件名修正
            const originalNameBase = selected.name.replace(/\.dwg$/i, "");
            const forcedFileName = `${originalNameBase}(VN版).dwg`;

            if (downloadUrl) {
                URL.revokeObjectURL(downloadUrl);
            }

            const objectUrl = URL.createObjectURL(blob);
            setDownloadUrl(objectUrl);

            // 自动下载
            const anchor = document.createElement("a");
            anchor.href = objectUrl;
            anchor.download = forcedFileName;
            anchor.style.display = "none";
            document.body.appendChild(anchor);
            anchor.click();
            document.body.removeChild(anchor);

            setLastResult({
                fileName: forcedFileName,
                processedEntities: response.headers.get("X-Processed-Entities"),
                translatedEntities: response.headers.get("X-Translated-Entities"),
                skippedEntities: response.headers.get("X-Skipped-Entities"),
                dwgVersion: response.headers.get("X-DWG-Version"),
                endpoint
            });

            message.success({
                content: "翻译完成，已开始下载",
                key: "dwg-translation"
            });
        } catch (error) {
            const isAbort = error instanceof DOMException && error.name === "AbortError";
            const reason = isAbort
                ? "翻译请求超时或被取消，请稍后重试"
                : error instanceof Error
                    ? error.message
                    : "未知错误";
            message.error({
                content: `翻译失败：${reason}`,
                key: "dwg-translation"
            });
        } finally {
            setIsTranslating(false);
            if (latestController.current === controller) {
                latestController.current = null;
            }
            clearTimeout(timeoutId);
        }
    };

    return (
        <Card>
            <Space direction="vertical" size="large" style={{ width: "100%" }}>
                <div>
                    <Title level={3} style={{ marginBottom: 8 }}>
                        DWG 翻译
                    </Title>
                    <Paragraph type="secondary" style={{ marginBottom: 0 }}>
                        上传 DWG 文件并调用翻译 API，处理完成后即可下载翻译结果。
                        默认使用 <Text code>{DEFAULT_ENDPOINT}</Text>，也可以通过环境变量{" "}
                        <Text code>VITE_DWG_TRANSLATION_ENDPOINT</Text> 配置接口地址。
                    </Paragraph>
                </div>

                <Space direction="vertical" size="middle" style={{ width: "100%" }}>
                    <label style={{ fontWeight: 500 }}>翻译接口地址</label>
                    <Input
                        placeholder="推荐使用 /api/dwg-translation 或完整接口地址"
                        value={endpoint}
                        onChange={e => setEndpoint(e.target.value)}
                        addonBefore="POST"
                        allowClear
                    />
                </Space>

                <Dragger
                    accept=".dwg"
                    maxCount={1}
                    multiple={false}
                    beforeUpload={() => false}
                    onChange={handleUploadChange}
                    fileList={fileList}
                >
                    <p className="ant-upload-drag-icon">
                        <InboxOutlined />
                    </p>
                    <p className="ant-upload-text">点击或拖拽 DWG 文件到此处</p>
                    <p className="ant-upload-hint">仅上传一个文件，提交后将调用翻译接口。</p>
                </Dragger>

                <Space align="center">
                    <Space size="small">
                        <span style={{ whiteSpace: 'nowrap' }}>字体缩放:</span>
                        <Select
                            value={fontScale}
                            style={{ width: 100 }}
                            onChange={setFontScale}
                            options={[
                                { value: "1.0", label: "100% " }, // 新增
                                { value: "0.9", label: "90%" },         // 新增
                                { value: "0.8", label: "80% " },
                                { value: "0.7", label: "70%" },
                                { value: "0.6", label: "60%" },
                                { value: "0.5", label: "50%" },
                                { value: "0.4", label: "40%" },
                    
                                
                            ]}
                        />
                    </Space>

                    <Button
                        type="primary"
                        icon={<PlayCircleOutlined />}
                        loading={isTranslating}
                        onClick={handleTranslate}
                        disabled={!fileList.length}
                    >
                        开始翻译
                    </Button>
                    
                    {downloadUrl && lastResult && (
                        <>
                            <Button
                                icon={<DownloadOutlined />}
                                href={downloadUrl}
                                download={lastResult.fileName}
                                type="default"
                            >
                                重新下载
                            </Button>
                            
                            <Button
                                icon={<EyeOutlined />}
                                onClick={handlePreview}
                            >
                                预览文件
                            </Button>
                        </>
                    )}
                </Space>

                {lastResult && (
                    <Alert
                        type="success"
                        showIcon
                        message="翻译完成"
                        description={
                            <Descriptions
                                size="small"
                                column={1}
                                bordered
                                style={{ marginTop: 8 }}
                            >
                                <Descriptions.Item label="下载文件名">
                                    <Text code>{lastResult.fileName}</Text>
                                </Descriptions.Item>
                                <Descriptions.Item label="接口地址">
                                    <Text code>{lastResult.endpoint}</Text>
                                </Descriptions.Item>
                                <Descriptions.Item label="处理文本实体">
                                    {lastResult.processedEntities ?? "-"}
                                </Descriptions.Item>
                                <Descriptions.Item label="已翻译实体">
                                    {lastResult.translatedEntities ?? "-"}
                                </Descriptions.Item>
                                <Descriptions.Item label="跳过实体">
                                    {lastResult.skippedEntities ?? "-"}
                                </Descriptions.Item>
                                <Descriptions.Item label="DWG 版本">
                                    {lastResult.dwgVersion ?? "-"}
                                </Descriptions.Item>
                                <Descriptions.Item label="字体缩放">
                                    <Text>{Number(fontScale) * 100}%</Text>
                                </Descriptions.Item>
                            </Descriptions>
                        }
                    />
                )}
            </Space>
        </Card>
    );
};

export default DwgTranslationPage;