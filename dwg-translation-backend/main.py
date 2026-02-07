from __future__ import annotations

import logging
import shutil
import tempfile
from datetime import datetime
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from pipeline import run_full_pipeline

app = FastAPI(title="DWG Translator", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://115.175.224.216:47862"],
    allow_methods=["POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=[
        "Content-Disposition",
        "X-Processed-Entities",
        "X-Translated-Entities",
        "X-Skipped-Entities",
        "X-DWG-Version",
    ],
)

LOG_DIR = Path(__file__).resolve().parent / "logs"
LOG_DIR.mkdir(exist_ok=True)
LOG_FILE = LOG_DIR / "dwg-translator.log"

logger = logging.getLogger("dwg-translator")
logger.setLevel(logging.INFO)
logger.propagate = False

if not logger.handlers:
    formatter = logging.Formatter(
        "%(asctime)s %(levelname)s %(name)s - %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    file_handler = logging.FileHandler(LOG_FILE, encoding="utf-8")
    file_handler.setFormatter(formatter)
    logger.addHandler(file_handler)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start_time = datetime.now()
    start_str = start_time.strftime("%Y-%m-%d %H:%M:%S")
    logger.info(
        "[%s] START %s %s", start_str, request.method, request.url.path
    )

    try:
        response = await call_next(request)
        status_code = response.status_code
        return response
    except Exception as exc:  # pragma: no cover - logging unexpected errors
        error_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        logger.exception(
            "[%s] ERROR %s %s: %s",
            error_time,
            request.method,
            request.url.path,
            exc,
        )
        raise
    finally:
        end_time = datetime.now()
        end_str = end_time.strftime("%Y-%m-%d %H:%M:%S")
        duration = (end_time - start_time).total_seconds()
        # 注意：status_code 可能在异常时未定义，因此用 getattr 保护
        status_code = locals().get("status_code", None)
        logger.info(
            "[%s] END   %s %s status=%s duration=%.3fs",
            end_str,
            request.method,
            request.url.path,
            status_code,
            duration,
        )


@app.get("/health")
def health() -> JSONResponse:
    return JSONResponse({"status": "ok"})


@app.post("/translate")
async def translate_dwg(
    background_tasks: BackgroundTasks, file: UploadFile = File(...)
) -> FileResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing DWG file name")

    suffix = Path(file.filename).suffix or ".dwg"
    temp_dir = Path(tempfile.mkdtemp(prefix="dwg-translate-"))
    input_path = temp_dir / Path(file.filename).name
    output_path = temp_dir / f"{input_path.stem}_translated{suffix}"

    upload_start = datetime.now()
    contents = await file.read()
    upload_end = datetime.now()
    upload_duration = (upload_end - upload_start).total_seconds()
    logger.info(
        "[%s] /translate upload finished file=%s size=%sB duration=%.3fs",
        upload_end.strftime("%Y-%m-%d %H:%M:%S"),
        file.filename,
        len(contents),
        upload_duration,
    )

    input_path.write_bytes(contents)

    pipeline_start = datetime.now()
    try:
        report = run_full_pipeline(
            input_path,
            output_path,
        )
    except Exception as exc:  # pragma: no cover - surfacing to client
        error_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        logger.exception(
            "[%s] /translate failed for %s: %s",
            error_time,
            file.filename,
            exc,
        )
        background_tasks.add_task(shutil.rmtree, temp_dir, ignore_errors=True)
        raise HTTPException(
            status_code=500, detail=f"Failed to translate DWG: {exc}"
        ) from exc

    pipeline_end = datetime.now()
    pipeline_duration = (pipeline_end - pipeline_start).total_seconds()

    # Clean up temporary files once the response is sent.
    background_tasks.add_task(shutil.rmtree, temp_dir, ignore_errors=True)

    download_name = f"{input_path.stem}_translated{suffix}"
    headers = {
        "X-Processed-Entities": str(report.processed),
        "X-Translated-Entities": str(report.translated),
        "X-Skipped-Entities": str(report.skipped),
        "X-DWG-Version": report.target_version,
    }

    finish_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    try:
        output_size = Path(report.output_path).stat().st_size
    except OSError:
        output_size = -1

    logger.info(
        "[%s] /translate success file=%s upload=%.3fs pipeline=%.3fs "
        "processed=%s translated=%s skipped=%s output=%s output_size=%sB "
        "version=%s",
        finish_time,
        file.filename,
        upload_duration,
        pipeline_duration,
        report.processed,
        report.translated,
        report.skipped,
        report.output_path,
        output_size,
        report.target_version,
    )

    return FileResponse(
        path=report.output_path,
        media_type="application/acad",
        filename=download_name,
        headers=headers,
    )


@app.get("/")
def root() -> JSONResponse:
    return JSONResponse(
        {
            "message": "DWG translation service",
            "endpoints": {"translate": "/translate", "health": "/health"},
        }
    )
