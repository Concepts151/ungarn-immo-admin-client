import { cleanParams, createNewUserInDatabase, withToast } from "@/lib/utils";
import {
  BuyersResponse,
  FiltersState,
  Property,
  SellersResponse,
  UsersResponse,
  UserStatsResponse,
  Village,
  VillagesResponse,
  VillageStatsResponse,
  PageConfig,
  PageConfigsResponse,
  PageContentResponse,
  ContentStatsResponse,
} from "@/types/index.t";
import { GetSellerPropertiesResponse } from "@/types/seller.t";
import { getSession } from "next-auth/react";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

// Types for admin endpoints
export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: "SELLER" | "BUYER" | "ADMIN" | "MODERATOR";
  phone?: string;
  createdAt: string;
  updatedAt: string;
  matrixUserId?: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  isSellerVerified: boolean;
  avatarUrl?: string;
  exposesCount: number;
}

export interface Seller {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  isSellerVerified: boolean;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  matrixUserId?: string;
  propertyStats: {
    total: number;
    inReview: number;
    published: number;
    sold: number;
    rejected: number;
  };
  recentProperties: any[];
}

export interface Buyer {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  isEmailVerified: boolean;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
  matrixUserId?: string;
}

export const api = createApi({
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3005",
    prepareHeaders: async (headers) => {
      const session: any = await getSession();
      if (session?.accessToken) {
        headers.set("Authorization", `Bearer ${session.accessToken}`);
      }
      return headers;
    },
  }),
  reducerPath: "api",
  tagTypes: ["Properties", "Users", "Sellers", "Buyers", "Villages", "Content"],
  endpoints: (build) => ({
    getAuthUser: build.query<any, void>({
      queryFn: async (_, _queryApi, _extraoptions, fetchWithBQ) => {
        try {
          const session: any = await getSession();
          if (!session) return { data: null };

          const user = session.user;
          const userRole = user?.role;
          const accessToken = session.accessToken;

          const endpoint =
            userRole === "BUYER"
              ? `/buyer/${user?.id}`
              : userRole === "SELLER"
              ? `/seller/${user?.id}`
              : userRole === "ADMIN"
              ? "" // Admin-specific details can be fetched here if needed
              : "";

          // For admins, we might just return the session user if there's no specific admin profile endpoint
          let userData = user;
          if (endpoint) {
            const userDetailsResponse = await fetchWithBQ(endpoint);
            if (userDetailsResponse.data) {
              userData = { ...user, ...(userDetailsResponse.data as object) };
            }
          }

          // Get Matrix credentials if user has a matrixUserId
          let matrixCredentials = null;
          const castedUserData = userData as {
            matrixUserId?: string;
            matrixPassword?: string;
          };
          
          if (castedUserData?.matrixUserId && castedUserData?.matrixPassword) {
            try {
              const matrixResponse = await fetchWithBQ({
                url: "auth/matrix-token",
                method: "POST",
                body: {
                  matrixUserId: castedUserData.matrixUserId,
                  matrixPassword: castedUserData.matrixPassword,
                },
              });

              if (matrixResponse.data) {
                matrixCredentials = matrixResponse.data;
              }
            } catch (matrixError) {
              console.error("Failed to get Matrix credentials:", matrixError);
            }
          }

          return {
            data: {
              user: userData,
              userRole: userRole,
              matrix: matrixCredentials,
            },
          };
        } catch (error: any) {
          return { error: error.message || "Error fetching auth user" };
        }
      },
    }),
    // property related endpoints
    // Create property endpoint
    createProperty: build.mutation<any, any>({
      query: (propertyData) => ({
        url: "properties",
        method: "POST",
        body: propertyData,
      }),
      invalidatesTags: [{ type: "Properties", id: "LIST" }],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Property created successfully!",
          error: "Failed to create property.",
        });
      },
    }),
    updateProperty: build.mutation<any, { id: string; data: any }>({
      query: ({ id, data }) => ({
        url: `properties/${id}`,
        method: "PUT",
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Properties", id },
        { type: "Properties", id: "LIST" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Property updated successfully!",
          error: "Failed to update property.",
        });
      },
    }),
    getProperties: build.query<
      Property[],
      Partial<FiltersState & { favoriteIds?: number[] }>
    >({
      query: (filters) => {
        const params = cleanParams({
          Location: filters.location,
          priceMin: filters.priceRange?.[0],
          priceMax: filters.priceRange?.[1],
          bedrooms: filters.beds,
          bathrooms: filters.baths,
          propertyType: filters.propertyType,
          livingAreaMin: filters.squareFeet?.[0],
          livingAreaMax: filters.squareFeet?.[1],
          latitude: filters.coordinates?.[1],
          longitude: filters.coordinates?.[0],
        });

        console.log(params);

        return { url: "properties", params };
      },
      providesTags: (result) =>
        result && Array.isArray(result)
          ? [...result.map(({ id }) => ({ type: "Properties" as const, id }))]
          : [{ type: "Properties", id: "LIST" }],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          error: "Failed to fetch properties.",
        });
      },
    }),
    getProperty: build.query<Property, string>({
      query: (id) => `properties/${id}`,
      providesTags: (result, error, id) => [
        { type: "Properties", id: result?.id },
      ],
    }),
    getSellerProperties: build.query<GetSellerPropertiesResponse, string>({
      query: (sellerId) => `seller/${sellerId}/properties`,
      providesTags: (result, error, sellerId) => [
        { type: "Properties", id: sellerId },
      ],
    }),
    getPropertyTypes: build.query<any, void>({
      query: () => `property-type/stats`,
      providesTags: (result) => [{ type: "Properties", id: "PROPERTY_TYPES" }],
    }),

    // Admin User Management Endpoints
    getAllUsers: build.query<
      UsersResponse,
      {
        page?: number;
        limit?: number;
        role?: string;
        status?: string;
        search?: string;
        sortBy?: string;
        sortOrder?: string;
      }
    >({
      query: (params) => ({
        url: "admin/users",
        params: cleanParams(params),
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.users.map(({ id }) => ({ type: "Users" as const, id })),
              { type: "Users", id: "LIST" },
            ]
          : [{ type: "Users", id: "LIST" }],
    }),

    getAllSellers: build.query<
      SellersResponse,
      {
        page?: number;
        limit?: number;
        search?: string;
        sortBy?: string;
        sortOrder?: string;
      }
    >({
      query: (params) => ({
        url: "admin/sellers",
        params: cleanParams(params),
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.sellers.map(({ id }) => ({
                type: "Sellers" as const,
                id,
              })),
              { type: "Sellers", id: "LIST" },
            ]
          : [{ type: "Sellers", id: "LIST" }],
    }),

    getAllBuyers: build.query<
      BuyersResponse,
      {
        page?: number;
        limit?: number;
        search?: string;
        sortBy?: string;
        sortOrder?: string;
      }
    >({
      query: (params) => ({
        url: "admin/buyers",
        params: cleanParams(params),
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.buyers.map(({ id }) => ({
                type: "Buyers" as const,
                id,
              })),
              { type: "Buyers", id: "LIST" },
            ]
          : [{ type: "Buyers", id: "LIST" }],
    }),

    getUserById: build.query<any, string>({
      query: (id) => `admin/users/${id}`,
      providesTags: (result, error, id) => [{ type: "Users", id }],
    }),

    updateUserStatus: build.mutation<any, { id: string; status: string }>({
      query: ({ id, status }) => ({
        url: `admin/users/${id}/status`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Users", id },
        { type: "Users", id: "LIST" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "User status updated successfully!",
          error: "Failed to update user status.",
        });
      },
    }),

    deleteUser: build.mutation<any, { id: string; soft?: boolean }>({
      query: ({ id, soft = true }) => ({
        url: `admin/users/${id}`,
        method: "DELETE",
        params: { soft },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Users", id },
        { type: "Users", id: "LIST" },
        { type: "Sellers", id: "LIST" },
        { type: "Buyers", id: "LIST" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "User deleted successfully!",
          error: "Failed to delete user.",
        });
      },
    }),

    getUserStats: build.query<UserStatsResponse, void>({
      query: () => "admin/users/stats",
      providesTags: [{ type: "Users", id: "STATS" }],
    }),

    // Village Admin Endpoints
    getAllVillages: build.query<
      VillagesResponse,
      {
        page?: number;
        limit?: number;
        search?: string;
        county?: string;
        status?: string;
        sortBy?: string;
        sortOrder?: string;
      }
    >({
      query: (params) => ({
        url: "admin/villages",
        params: cleanParams(params),
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.villages.map(({ id }) => ({
                type: "Villages" as const,
                id,
              })),
              { type: "Villages", id: "LIST" },
            ]
          : [{ type: "Villages", id: "LIST" }],
    }),

    getVillageById: build.query<Village, string>({
      query: (id) => `admin/villages/${id}`,
      providesTags: (result, error, id) => [{ type: "Villages", id }],
    }),
    createVillage: build.mutation<any, any>({
      query: (villageData) => ({
        url: "admin/villages",
        method: "POST",
        body: villageData,
      }),
      invalidatesTags: [{ type: "Villages", id: "LIST" }],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Village created successfully!",
          error: "Failed to create village.",
        });
      },
    }),
    updateVillage: build.mutation<any, { id: string; data: any }>({
      query: ({ id, data }) => ({
        url: `admin/villages/${id}`,
        method: "PUT",
        body: data,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Villages", id },
        { type: "Villages", id: "LIST" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Village updated successfully!",
          error: "Failed to update village.",
        });
      },
    }),
    updateVillageStatus: build.mutation<any, { id: string; status: string }>({
      query: ({ id, status }) => ({
        url: `admin/villages/${id}/status`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Villages", id },
        { type: "Villages", id: "LIST" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Village status updated successfully!",
          error: "Failed to update village status.",
        });
      },
    }),
    deleteVillage: build.mutation<any, string>({
      query: (id) => ({
        url: `admin/villages/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (result, error, id) => [
        { type: "Villages", id },
        { type: "Villages", id: "LIST" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Village deleted successfully!",
          error: "Failed to delete village.",
        });
      },
    }),
    getVillageStats: build.query<VillageStatsResponse, void>({
      query: () => "admin/villages/stats",
      providesTags: [{ type: "Villages", id: "STATS" }],
    }),

    getCounties: build.query<{ counties: string[] }, void>({
      query: () => "admin/villages/counties",
      providesTags: [{ type: "Villages", id: "COUNTIES" }],
    }),

    // ============================================
    // CMS CONTENT ENDPOINTS
    // ============================================

    // Get all page configs
    getPageConfigs: build.query<PageConfigsResponse, void>({
      query: () => "admin/content/pages",
      providesTags: [{ type: "Content", id: "PAGES" }],
    }),

    // Get page config by key
    getPageConfigByKey: build.query<PageConfig, string>({
      query: (pageKey) => `admin/content/pages/${pageKey}/config`,
      providesTags: (_result, _error, pageKey) => [{ type: "Content", id: pageKey }],
    }),

    // Get page content
    getPageContent: build.query<PageContentResponse, { pageKey: string; language?: string }>({
      query: ({ pageKey, language }) => ({
        url: `admin/content/pages/${pageKey}`,
        params: language ? { language } : undefined,
      }),
      providesTags: (_result, _error, { pageKey }) => [
        { type: "Content", id: `CONTENT_${pageKey}` },
      ],
    }),

    // Update single content item
    updatePageContent: build.mutation<
      any,
      { pageKey: string; sectionKey: string; language: string; content: string }
    >({
      query: ({ pageKey, ...body }) => ({
        url: `admin/content/pages/${pageKey}`,
        method: "PUT",
        body,
      }),
      invalidatesTags: (_result, _error, { pageKey }) => [
        { type: "Content", id: `CONTENT_${pageKey}` },
        { type: "Content", id: "STATS" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Content updated successfully!",
          error: "Failed to update content.",
        });
      },
    }),

    // Bulk update content
    bulkUpdatePageContent: build.mutation<
      any,
      { pageKey: string; contents: Array<{ sectionKey: string; language: string; content: string }> }
    >({
      query: ({ pageKey, contents }) => ({
        url: `admin/content/pages/${pageKey}/bulk`,
        method: "PUT",
        body: { contents },
      }),
      invalidatesTags: (_result, _error, { pageKey }) => [
        { type: "Content", id: `CONTENT_${pageKey}` },
        { type: "Content", id: "STATS" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "All content saved successfully!",
          error: "Failed to save content.",
        });
      },
    }),

    // Import content from JSON
    importContentFromJson: build.mutation<
      any,
      { pageKey: string; language: string; content: Record<string, string> }
    >({
      query: (body) => ({
        url: "admin/content/import",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "Content", id: "PAGES" },
        { type: "Content", id: "STATS" },
      ],
      async onQueryStarted(_, { queryFulfilled }) {
        await withToast(queryFulfilled, {
          success: "Content imported successfully!",
          error: "Failed to import content.",
        });
      },
    }),

    // Get content stats
    getContentStats: build.query<ContentStatsResponse, void>({
      query: () => "admin/content/stats",
      providesTags: [{ type: "Content", id: "STATS" }],
    }),
  }),
});

export const {
  useGetPropertiesQuery,
  useGetAuthUserQuery,
  useCreatePropertyMutation,
  useGetPropertyQuery,
  useGetSellerPropertiesQuery,
  useGetPropertyTypesQuery,
  useUpdatePropertyMutation,
  useGetAllUsersQuery,
  useGetAllSellersQuery,
  useGetAllBuyersQuery,
  useGetUserByIdQuery,
  useUpdateUserStatusMutation,
  useDeleteUserMutation,
  useGetUserStatsQuery,
  useGetAllVillagesQuery,
  useGetVillageByIdQuery,
  useCreateVillageMutation,
  useUpdateVillageMutation,
  useUpdateVillageStatusMutation,
  useDeleteVillageMutation,
  useGetVillageStatsQuery,
  useGetCountiesQuery,
  // CMS Content hooks
  useGetPageConfigsQuery,
  useGetPageConfigByKeyQuery,
  useGetPageContentQuery,
  useUpdatePageContentMutation,
  useBulkUpdatePageContentMutation,
  useImportContentFromJsonMutation,
  useGetContentStatsQuery,
} = api;
