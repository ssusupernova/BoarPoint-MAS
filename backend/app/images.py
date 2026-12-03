import os
import json
import uuid
from typing import List, Literal
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.db_models import (
    Property,
    PropertyImage,
    Room,
    RoomImage,
    User,
)


router = APIRouter(prefix="/api/images", tags=["images"])

PROFILE_BUCKET = "profile-photos"
PROPERTY_BUCKET = "property-photos"
ROOM_BUCKET = "room-photos"
MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


class ReorderRequest(BaseModel):
    image_ids: List[str]


class ImagePayload(BaseModel):
    id: str
    image_url: str
    is_primary: bool
    display_order: int


def _supabase_config() -> tuple[str, str]:
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        raise HTTPException(
            status_code=500,
            detail="Supabase Storage configuration is missing.",
        )
    return url, key


def _storage_request(
    method: str,
    path: str,
    body: bytes | None = None,
    content_type: str = "application/json",
) -> dict:
    url, key = _supabase_config()
    request = Request(
        f"{url}{path}",
        data=body,
        method=method,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": content_type,
        },
    )
    try:
        with urlopen(request, timeout=30) as response:
            raw = response.read()
            return json.loads(raw) if raw else {}
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")
        raise HTTPException(
            status_code=502,
            detail=f"Supabase Storage request failed: {detail}",
        ) from exc
    except URLError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Could not reach Supabase Storage: {exc.reason}",
        ) from exc


def _upload_object(bucket: str, path: str, content: bytes, content_type: str) -> None:
    _storage_request(
        "POST",
        f"/storage/v1/object/{bucket}/{path}",
        content,
        content_type,
    )


def _delete_objects(bucket: str, paths: List[str]) -> None:
    _storage_request(
        "DELETE",
        f"/storage/v1/object/{bucket}",
        json.dumps({"prefixes": paths}).encode("utf-8"),
    )


def _public_url(bucket: str, path: str) -> str:
    url, _ = _supabase_config()
    return f"{url}/storage/v1/object/public/{bucket}/{path}"


def _signed_url(path: str) -> str:
    url, _ = _supabase_config()
    result = _storage_request(
        "POST",
        f"/storage/v1/object/sign/{PROFILE_BUCKET}",
        json.dumps({"expiresIn": 3600, "paths": [path]}).encode("utf-8"),
    )
    signed = result.get("signedURL") or (
        result[0].get("signedURL") if isinstance(result, list) and result else None
    )
    if not signed:
        raise HTTPException(status_code=502, detail="Could not create a profile image URL.")
    return f"{url}{signed}" if signed.startswith("/") else signed


async def _read_image(file: UploadFile) -> tuple[bytes, str]:
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Only JPEG, PNG, and WebP images are supported.",
        )
    content = await file.read(MAX_IMAGE_BYTES + 1)
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the 5 MB size limit.",
        )
    if not content:
        raise HTTPException(status_code=422, detail="The selected image is empty.")
    return content, content_type


def _extension(content_type: str) -> str:
    return {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[content_type]


def _require_provider(user: User) -> None:
    if user.role != "provider":
        raise HTTPException(status_code=403, detail="Provider access required.")


def _owned_property(db: Session, property_id: str, user: User) -> Property:
    property_record = db.query(Property).filter(Property.id == property_id).first()
    if not property_record:
        raise HTTPException(status_code=404, detail="Property not found.")
    if str(property_record.provider_id) != str(user.id):
        raise HTTPException(status_code=403, detail="You can only manage your own property images.")
    return property_record


def _owned_room(db: Session, room_id: str, user: User) -> Room:
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found.")
    _owned_property(db, str(room.property_id), user)
    return room


@router.post("/profile")
async def upload_profile_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content, content_type = await _read_image(file)
    path = f"{current_user.id}/{uuid.uuid4()}.{_extension(content_type)}"
    old_path = current_user.profile_photo_url

    _upload_object(PROFILE_BUCKET, path, content, content_type)
    current_user.profile_photo_url = path
    try:
        db.commit()
        db.refresh(current_user)
    except Exception:
        db.rollback()
        _delete_objects(PROFILE_BUCKET, [path])
        raise HTTPException(status_code=500, detail="Could not save the profile photo.")

    if old_path:
        try:
            _delete_objects(PROFILE_BUCKET, [old_path])
        except HTTPException:
            pass

    return {
        "success": True,
        "message": "Profile photo uploaded.",
        "profile_photo_url": _signed_url(path),
    }


@router.get("/profile")
def get_profile_photo(
    current_user: User = Depends(get_current_user),
):
    if not current_user.profile_photo_url:
        return {"success": True, "profile_photo_url": None}
    return {
        "success": True,
        "profile_photo_url": _signed_url(current_user.profile_photo_url),
    }


@router.delete("/profile")
def delete_profile_photo(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    path = current_user.profile_photo_url
    if not path:
        return {"success": True, "message": "No profile photo to delete."}
    current_user.profile_photo_url = None
    db.commit()
    try:
        _delete_objects(PROFILE_BUCKET, [path])
    except HTTPException:
        pass
    return {"success": True, "message": "Profile photo deleted."}


def _property_payload(db: Session, property_id: str) -> dict:
    records = (
        db.query(PropertyImage)
        .filter(PropertyImage.property_id == property_id)
        .order_by(PropertyImage.is_primary.desc(), PropertyImage.display_order.asc(), PropertyImage.created_at.asc())
        .all()
    )
    return {
        "success": True,
        "images": [
            {
                "id": str(record.id),
                "image_url": _public_url(PROPERTY_BUCKET, record.image_url),
                "is_primary": record.is_primary,
                "display_order": record.display_order,
            }
            for record in records
        ],
    }


@router.get("/properties/{property_id}")
def list_property_images(
    property_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not db.query(Property).filter(Property.id == property_id).first():
        raise HTTPException(status_code=404, detail="Property not found.")
    return _property_payload(db, property_id)


@router.post("/properties/{property_id}", status_code=201)
async def upload_property_images(
    property_id: str,
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_property(db, property_id, current_user)
    uploaded: List[tuple[str, str]] = []
    records: List[PropertyImage] = []
    try:
        count = db.query(PropertyImage).filter(PropertyImage.property_id == property_id).count()
        for index, file in enumerate(files):
            content, content_type = await _read_image(file)
            path = f"{property_id}/{uuid.uuid4()}.{_extension(content_type)}"
            _upload_object(PROPERTY_BUCKET, path, content, content_type)
            uploaded.append((path, content_type))
            record = PropertyImage(
                property_id=property_id,
                image_url=path,
                is_primary=(count == 0 and index == 0),
                display_order=count + index,
            )
            db.add(record)
            records.append(record)
        db.commit()
    except HTTPException:
        db.rollback()
        _delete_objects(PROPERTY_BUCKET, [path for path, _ in uploaded])
        raise
    except Exception:
        db.rollback()
        _delete_objects(PROPERTY_BUCKET, [path for path, _ in uploaded])
        raise HTTPException(status_code=500, detail="Could not save property images.")
    return _property_payload(db, property_id)


@router.patch("/properties/{property_id}/images/{image_id}/primary")
def set_property_primary(
    property_id: str,
    image_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_property(db, property_id, current_user)
    record = db.query(PropertyImage).filter(
        PropertyImage.id == image_id,
        PropertyImage.property_id == property_id,
    ).first()
    if not record:
        raise HTTPException(status_code=404, detail="Property image not found.")
    db.query(PropertyImage).filter(PropertyImage.property_id == property_id).update(
        {PropertyImage.is_primary: False}
    )
    record.is_primary = True
    db.commit()
    return _property_payload(db, property_id)


@router.patch("/properties/{property_id}/images/reorder")
def reorder_property_images(
    property_id: str,
    request: ReorderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_property(db, property_id, current_user)
    records = db.query(PropertyImage).filter(PropertyImage.property_id == property_id).all()
    by_id = {str(record.id): record for record in records}
    if set(request.image_ids) != set(by_id):
        raise HTTPException(status_code=422, detail="The image list must include every property image exactly once.")
    for order, image_id in enumerate(request.image_ids):
        by_id[image_id].display_order = order
    db.commit()
    return _property_payload(db, property_id)


@router.delete("/properties/{property_id}/images/{image_id}")
def delete_property_image(
    property_id: str,
    image_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_property(db, property_id, current_user)
    record = db.query(PropertyImage).filter(
        PropertyImage.id == image_id,
        PropertyImage.property_id == property_id,
    ).first()
    if not record:
        raise HTTPException(status_code=404, detail="Property image not found.")
    db.delete(record)
    db.commit()
    _delete_objects(PROPERTY_BUCKET, [record.image_url])
    return {"success": True, "message": "Property image deleted."}


def _room_payload(db: Session, room_id: str) -> dict:
    records = (
        db.query(RoomImage)
        .filter(RoomImage.room_id == room_id)
        .order_by(RoomImage.is_primary.desc(), RoomImage.display_order.asc(), RoomImage.created_at.asc())
        .all()
    )
    return {
        "success": True,
        "images": [
            {
                "id": str(record.id),
                "image_url": _public_url(ROOM_BUCKET, record.image_url),
                "is_primary": record.is_primary,
                "display_order": record.display_order,
            }
            for record in records
        ],
    }


@router.get("/rooms/{room_id}")
def list_room_images(
    room_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not db.query(Room).filter(Room.id == room_id).first():
        raise HTTPException(status_code=404, detail="Room not found.")
    return _room_payload(db, room_id)


@router.post("/rooms/{room_id}", status_code=201)
async def upload_room_images(
    room_id: str,
    files: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_room(db, room_id, current_user)
    uploaded: List[str] = []
    try:
        count = db.query(RoomImage).filter(RoomImage.room_id == room_id).count()
        for index, file in enumerate(files):
            content, content_type = await _read_image(file)
            path = f"{room_id}/{uuid.uuid4()}.{_extension(content_type)}"
            _upload_object(ROOM_BUCKET, path, content, content_type)
            uploaded.append(path)
            db.add(RoomImage(
                room_id=room_id,
                image_url=path,
                is_primary=(count == 0 and index == 0),
                display_order=count + index,
            ))
        db.commit()
    except HTTPException:
        db.rollback()
        _delete_objects(ROOM_BUCKET, uploaded)
        raise
    except Exception:
        db.rollback()
        _delete_objects(ROOM_BUCKET, uploaded)
        raise HTTPException(status_code=500, detail="Could not save room images.")
    return _room_payload(db, room_id)


@router.patch("/rooms/{room_id}/images/{image_id}/primary")
def set_room_primary(
    room_id: str,
    image_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_room(db, room_id, current_user)
    record = db.query(RoomImage).filter(
        RoomImage.id == image_id,
        RoomImage.room_id == room_id,
    ).first()
    if not record:
        raise HTTPException(status_code=404, detail="Room image not found.")
    db.query(RoomImage).filter(RoomImage.room_id == room_id).update(
        {RoomImage.is_primary: False}
    )
    record.is_primary = True
    db.commit()
    return _room_payload(db, room_id)


@router.patch("/rooms/{room_id}/images/reorder")
def reorder_room_images(
    room_id: str,
    request: ReorderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_room(db, room_id, current_user)
    records = db.query(RoomImage).filter(RoomImage.room_id == room_id).all()
    by_id = {str(record.id): record for record in records}
    if set(request.image_ids) != set(by_id):
        raise HTTPException(status_code=422, detail="The image list must include every room image exactly once.")
    for order, image_id in enumerate(request.image_ids):
        by_id[image_id].display_order = order
    db.commit()
    return _room_payload(db, room_id)


@router.delete("/rooms/{room_id}/images/{image_id}")
def delete_room_image(
    room_id: str,
    image_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_provider(current_user)
    _owned_room(db, room_id, current_user)
    record = db.query(RoomImage).filter(
        RoomImage.id == image_id,
        RoomImage.room_id == room_id,
    ).first()
    if not record:
        raise HTTPException(status_code=404, detail="Room image not found.")
    db.delete(record)
    db.commit()
    _delete_objects(ROOM_BUCKET, [record.image_url])
    return {"success": True, "message": "Room image deleted."}
