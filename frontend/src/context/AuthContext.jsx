import { createContext, useContext, useEffect, useState } from "react";

import { apiRequest } from "@/services/api";
import { useQueryClient } from "@tanstack/react-query";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    localStorage.removeItem("access_token");
    // async function loadUser() {
    //     if(!localStorage.getItem("access_token")) {
    //         setLoading(false)
    //         return
    //     }
    //     try{
    //         const currentUser = await apiRequest("/me")
    //         setUser(currentUser)
    //     }catch{
    //         localStorage.removeItem("access_token")
    //         setUser(null)
    //     }finally{
    //         setLoading(false)
    //     }

    // }
    // loadUser()
    apiRequest("/me")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function logout() {
    try {
      await apiRequest("/logout", { method: "POST" });
    } finally {
      setUser(null);
      queryClient.clear();
    }
  }

  async function refreshUser() {
    const currentUser = await apiRequest("/me");
    setUser(currentUser);
    return currentUser;
  }

//   function logout() {
//     localStorage.removeItem("access_token");
//     setUser(null);
//   }

  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
