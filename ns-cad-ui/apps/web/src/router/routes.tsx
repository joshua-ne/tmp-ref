import React from "react";
import { Navigate } from "react-router-dom";
import RootLayout from "../layouts/RootLayout";
import HomePage from "../pages/HomePage";
import DwgTranslationPage from "../pages/DwgTranslationPage";
import DxfViewerPage from "../pages/DxfViewerPage";
import DrawingReviewPlaceholderPage from "../pages/DrawingReviewPlaceholderPage";
import CadLinterPlaceholderPage from "../pages/CadLinterPlaceholderPage";
import SketcherPage from "@ns-cad/sketcher-ui";

const routes = [
    {
        path: "/",
        element: <RootLayout />,
        children: [
            {
                index: true,
                element: <HomePage />
            },
            {
                path: "sketcher",
                element: <SketcherPage />
            },
            {
                path: "dwg-translation",
                element: <DwgTranslationPage />
            },
            {
                path: "dwg-converter",
                element: <DxfViewerPage />
            },
            {
                path: "drawing-review",
                element: <DrawingReviewPlaceholderPage />
            },
            {
                path: "cad-linter",
                element: <CadLinterPlaceholderPage />
            },
            {
                path: "*",
                element: <Navigate to="/" replace />
            }
        ]
    }
];

export default routes;
