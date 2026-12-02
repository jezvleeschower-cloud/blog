from sqlalchemy.orm import Session

from app.models.setting import Setting


class SettingRepository:
    def __init__(self, db: Session):
        self.db = db

    def get(self, key: str) -> Setting | None:
        return self.db.get(Setting, key)

    def upsert(self, key: str, value: dict) -> None:
        row = self.db.get(Setting, key)
        if row:
            row.value = value  # objeto nuevo: SQLAlchemy detecta el cambio en JSON
        else:
            self.db.add(Setting(key=key, value=value))
        self.db.commit()
