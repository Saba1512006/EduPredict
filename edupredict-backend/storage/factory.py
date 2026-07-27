from __future__ import annotations

import logging
from dataclasses import replace

from config import Config
from storage.core import (
    DisabledStorageAdapter,
    StorageError,
    StorageSettings,
    UnavailableStorageAdapter,
)
from storage.hdfs_adapter import HdfsStorageAdapter
from storage.local_demo import LocalDemoStorageAdapter


LOGGER = logging.getLogger("edupredict.storage")
_STORAGE = None
_STORAGE_SIGNATURE = None


def build_storage(settings: StorageSettings, hdfs_client_factory=None):
    try:
        settings.validate()
    except StorageError as error:
        safe_settings = replace(
            settings,
            hdfs_enabled=False,
            local_demo_enabled=False,
            base_path="/edupredict",
        )
        return UnavailableStorageAdapter(safe_settings, error.message)

    if settings.hdfs_enabled:
        return HdfsStorageAdapter(settings, client_factory=hdfs_client_factory)
    if settings.local_demo_enabled:
        try:
            return LocalDemoStorageAdapter(settings)
        except StorageError as error:
            return UnavailableStorageAdapter(settings, error.message)
    return DisabledStorageAdapter(settings)


def _signature(settings: StorageSettings):
    return (
        settings.hdfs_enabled,
        settings.hdfs_url,
        settings.hdfs_user,
        settings.base_path,
        settings.timeout_seconds,
        settings.local_demo_enabled,
        settings.local_demo_path,
        settings.health_cache_seconds,
        settings.max_upload_bytes,
    )


def get_storage(force_refresh: bool = False):
    global _STORAGE, _STORAGE_SIGNATURE
    settings = StorageSettings.from_config(Config)
    signature = _signature(settings)
    if force_refresh or _STORAGE is None or signature != _STORAGE_SIGNATURE:
        _STORAGE = build_storage(settings)
        _STORAGE_SIGNATURE = signature
    return _STORAGE


def reset_storage_factory():
    global _STORAGE, _STORAGE_SIGNATURE
    _STORAGE = None
    _STORAGE_SIGNATURE = None


def initialize_storage():
    storage = get_storage(force_refresh=True)
    status = storage.health_check(force=True)
    if status["status"] == "local_demo":
        try:
            storage.ensure_project_directories()
            status = storage.health_check(force=True)
        except StorageError as error:
            status = {
                **status,
                "status": "unavailable",
                "initialized": False,
                "project_directories_ready": False,
                "error": error.message,
            }
    elif status["status"] == "connected":
        try:
            storage.ensure_project_directories()
            status = storage.health_check(force=True)
        except StorageError as error:
            status = {
                **status,
                "status": "degraded",
                "project_directories_ready": False,
                "error": error.message,
            }

    LOGGER.info(
        "Storage mode selected: %s; status: %s",
        status["display_name"],
        status["status"],
    )
    return status
