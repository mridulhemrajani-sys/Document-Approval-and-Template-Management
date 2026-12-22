from fastapi import Depends, HTTPException, status, Request, Response
from jose import jwt, JWTError
from dotenv import load_dotenv
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
import os
from fastapi.security import OAuth2PasswordBearer
import models
from models.users import UserStatus
from schemas import tokens
from db import get_db

load_dotenv()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login", auto_error=False)
expire_time = int(os.getenv('ACCESS_TOKEN_EXPIRE_MINUTES'))
algo = os.getenv('ALGORITHM')
secret_key = os.getenv('SECRET_KEY')

COOKIE_NAME = "access_token"
IS_PROD = os.getenv("ENV") == "production"

def set_auth_cookie(response : Response, token : str):
    response.set_cookie(key=COOKIE_NAME, value=token, max_age=expire_time * 60, 
                        httponly=True, secure=IS_PROD, samesite="lax", path="/")

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=expire_time) 

    to_encode.update({"exp" : expire})
    encoded_jwt = jwt.encode(to_encode, secret_key, algorithm=algo)
    return encoded_jwt

def verify_access_token(token: str, credentials_exception):
    try:
        payload = jwt.decode(token, secret_key, algorithms=[algo])
        raw_id = payload.get("id")
        if raw_id is None:
            print("error1")
            raise credentials_exception
        return tokens.TokenData(id=int(raw_id))
    except (JWTError, ValueError, TypeError):
        print("error2")
        raise credentials_exception

def get_current_user(
    request: Request,
    bearer: str | None = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    token = request.cookies.get(COOKIE_NAME) or bearer
    if not token:
        print("error3")
        raise credentials_exception

    token_data = verify_access_token(token, credentials_exception)

    user = db.query(models.User).filter(models.User.id == token_data.id).first()
    if user is None:
        print("error4")
        raise credentials_exception
    if user.status != UserStatus.APPROVED:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account has not been approved. Please contact an admin.")

    return user





