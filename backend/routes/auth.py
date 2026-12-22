from fastapi import Depends, APIRouter, HTTPException, status, Response
from security.jwt import COOKIE_NAME, set_auth_cookie
from fastapi.security.oauth2 import OAuth2PasswordRequestForm
from db import get_db
from schemas.auth import UserRegister, UserResponse
from schemas.tokens import Token
from sqlalchemy.orm import Session
from services.auth_services import AuthService
from models.users import UserStatus

auth_router = APIRouter(tags=['Authentication'])

from app import app

@auth_router.post("/register", response_model=UserResponse)
def register(RegisterModel : UserRegister, db : Session = Depends(get_db)):
    AuthService.check_existing_user(db,RegisterModel)

    new_user = AuthService.register_service(db,RegisterModel)
    return new_user



@auth_router.post("/login")
def login(response: Response, user_credentials: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    db_user = AuthService.check_user_exists(db,user_credentials)
    access_token = AuthService.login_service(db_user, user_credentials)

    if db_user.status != UserStatus.APPROVED:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your account has not been approved. Please contact an admin.")

    set_auth_cookie(response, access_token)
    return {"message" : "logged in"}

@auth_router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")


