// import Api from '../api/api'
// import { useEffect, useState } from "react";
// import { useNavigate } from "react-router-dom";
// import { useKeycloak } from "@react-keycloak/web";
// import Loading from "../Components/Loading";
// import { useTheme } from "../Components/ThemeContext";

// const TenantDetails = () => {
//   const { keycloak, initialized } = useKeycloak();
//   const { updateTheme } = useTheme();
//   const navigate = useNavigate();
//   const [authenticated, setAuthenticated] = useState(false);

//   // --- Tenant info from hostname ---
//   const hostname = window.location.hostname; // e.g., localhost
//   const VITE_KEYCLOAK_REALM_CLIENT = JSON.parse(
//     import.meta.env.VITE_KEYCLOAK_REALM_CLIENT
//   );
//   const tenantConfig = VITE_KEYCLOAK_REALM_CLIENT[hostname];
//   const tenantDomain = tenantConfig?.clientId || "default-client";
//   const tenantSplit = tenantDomain?.split(".");
//   const tenant_name = tenantSplit?.[0];
//   const domain = tenantSplit?.[1];

//   useEffect(() => {
//     const init = async () => {
//       if (!initialized || !keycloak?.authenticated) return;

//       setAuthenticated(true);

//       // --- STEP 1: Update Session Storage ---
//       updateSessionStorage();

//       // --- STEP 2: Fetch Tenant & User Info ---
//       await isTenantExists();

//       // --- STEP 3: Load Tenant Theme ---
//       await getTenantThemeByTenantId();

//       // --- STEP 4: Set role & navigate based on it ---
//       const roles =
//         keycloak.tokenParsed?.resource_access?.[keycloak.tokenParsed.azp]
//           ?.roles || [];
//       if (roles.length > 0) {
//         const firstRole = roles[0];
//         const hyphenCount = (firstRole.match(/-/g) || []).length;

//         if (hyphenCount === 1) {
//           sessionStorage.setItem("role", firstRole.split("-")[1]);
//         } else if (hyphenCount === 2) {
//           sessionStorage.setItem("branch", firstRole.split("-")[1]);
//           sessionStorage.setItem("role", firstRole.split("-")[2]);
//         }
//       }

//       const role = sessionStorage.getItem("role");
//       if (role === "ADMIN" || role === "M") {
//         navigate(`/DashBoard`);
//       } else if (role === "O") {
//         navigate(`/CustomerDetails`);
//       } else {
//         console.warn("⚠️ No matching role found, staying on tenant page");
//       }
//     };

//     init();
//   }, [initialized, keycloak, tenantDomain, navigate]);

//   const updateSessionStorage = () => {
//     if (!keycloak) return;

//     sessionStorage.setItem("access_token", keycloak.token);
//     sessionStorage.setItem("refresh_token", keycloak.refreshToken);
//     sessionStorage.setItem("id_token", keycloak.idToken);
//     sessionStorage.setItem("realm", keycloak.realm);
//     const username = keycloak.tokenParsed?.preferred_username || "Unknown User";
//     sessionStorage.setItem("username", username);
//     const clientId = keycloak.tokenParsed?.azp || "default-client";
//     sessionStorage.setItem("client_id", clientId);
//   };

//   const isTenantExists = async () => {
//     try {
//       const tenant = await Api.get(
//         `${
//           import.meta.env.VITE_BACKEND_URL
//         }/tenant/getTenantByTenantNameAndTenantDomain/.${domain}`,
//         {
//           headers: {
//             "x-client-id": sessionStorage.getItem("client_id"),
//           },
//           withCredentials: true,
//         }
//       );

//       const tenant_id = tenant.data.data[0].tenant_id;
//       sessionStorage.setItem("tenant_id", tenant_id);

//       if (sessionStorage.getItem("branch")) {
//         const branch = await Api.get(
//           `${
//             import.meta.env.VITE_BACKEND_URL
//           }/branch/getBranchByTenantIdAndBranchName/${tenant_id}/${sessionStorage.getItem(
//             "branch"
//           )}`,
//           {
//             headers: {
//               "x-client-id": sessionStorage.getItem("client_id"),
//             },
//             withCredentials: true,
//           }
//         );
//         const branch_id = branch.data.data[0].branch_id;
//         sessionStorage.setItem("branch_id", branch_id);
//       }

//       const full_name = sessionStorage.getItem("username");
//       try {
//         const response = await Api.get(
//           `${
//             import.meta.env.VITE_BACKEND_URL
//           }/user/getUserByTenantIdAndUserName/${tenant_id}/${full_name}`,
//           {
//             headers: {
//               "x-client-id": sessionStorage.getItem("client_id"),
//             },
//             withCredentials: true,
//           }
//         );
//         if (response.status === 200) {
//           sessionStorage.setItem("user_id", response.data.data[0].user_id);
//         }
//       } catch (err) {
//         window.FailedMSG(err.message);
//       }
//     } catch (err) {
//       console.error(err.message);
//       navigate(`/`);
//     }
//   };

//   const getTenantThemeByTenantId = async () => {
//     const tenantId = sessionStorage.getItem("tenant_id");
//     const response = await Api.get(
//       `/tenant/getTenant/${tenantId}`,
//       {
//         headers: {
//           "x-client-id": sessionStorage.getItem("client_id"),
//         },
//         withCredentials: true,
//       }
//     );

//     const themeData = response.data.data[0];
//     updateTheme({
//       name: themeData.tenant_app_name || "Instant Gold",
//       logo: themeData.tenant_app_logo || "",
//       font: themeData.tenant_app_font || "Nunito",
//       colors: {
//         background: themeData.tenant_app_themes?.background || "#211951",
//         primary: themeData.tenant_app_themes?.primary || "#836FFF",
//         secondary: themeData.tenant_app_themes?.secondary || "#FF9A00",
//         tertiary: themeData.tenant_app_themes?.tertiary || "#EEF5FF",
//       },
//     });

//     window.SuccessMSG("Login Successfully");
//   };

//   return <Loading />;
// };

// export default TenantDetails;
