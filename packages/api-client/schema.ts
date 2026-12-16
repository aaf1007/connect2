export interface paths {
    "/profile/facts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Facts */
        get: operations["list_facts_profile_facts_get"];
        put?: never;
        /** Create Fact */
        post: operations["create_fact_profile_facts_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/profile/facts/{entry_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Edit Fact */
        put: operations["edit_fact_profile_facts__entry_id__put"];
        post?: never;
        /** Remove Fact */
        delete: operations["remove_fact_profile_facts__entry_id__delete"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/profile/imports/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Preview */
        post: operations["preview_profile_imports_preview_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/profile/imports/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Confirm */
        post: operations["confirm_profile_imports_confirm_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Me */
        get: operations["me_me_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** Account */
        Account: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Email */
            email: string;
        };
        /** Achievement */
        Achievement: {
            /** Statement */
            statement: string;
        };
        /** AchievementInput */
        AchievementInput: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "achievement";
            details: components["schemas"]["Achievement"];
        };
        /** Candidate */
        Candidate: {
            /**
             * Id
             * Format: uuid
             */
            id?: string;
            /**
             * Kind
             * @enum {string}
             */
            kind: "role" | "achievement" | "skill" | "education";
            /** Page */
            page: number;
            /** Excerpt */
            excerpt: string;
            /** Details */
            details: {
                [key: string]: string | boolean | null;
            };
            /** Issues */
            issues?: string[];
            /** Role Id */
            role_id?: string | null;
            /** Duplicate Id */
            duplicate_id?: string | null;
            /** Saved Version */
            saved_version?: number | null;
        };
        /** Confirmation */
        Confirmation: {
            /** Ticket */
            ticket: string;
            /** Selections */
            selections: components["schemas"]["Selection"][];
        };
        /** Education */
        Education: {
            /** Start */
            start?: string | null;
            /** End */
            end?: string | null;
            /**
             * Current
             * @default false
             */
            current: boolean;
            /** Institution */
            institution: string;
            /** Program */
            program: string;
        };
        /** EducationInput */
        EducationInput: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "education";
            details: components["schemas"]["Education"];
        };
        /** Health */
        Health: {
            /**
             * Status
             * @constant
             */
            status: "ok";
        };
        /** NewAchievement */
        NewAchievement: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "achievement";
            details: components["schemas"]["Achievement"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /**
             * Role Id
             * Format: uuid
             */
            role_id: string;
        };
        /** NewEducation */
        NewEducation: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "education";
            details: components["schemas"]["Education"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /** NewRole */
        NewRole: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "role";
            details: components["schemas"]["Role"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /** NewSkill */
        NewSkill: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "skill";
            details: components["schemas"]["Skill"];
            /**
             * Id
             * Format: uuid
             */
            id: string;
        };
        /** Preview */
        Preview: {
            /** Candidates */
            candidates?: components["schemas"]["Candidate"][];
            /** Skipped Pages */
            skipped_pages?: number[];
            /** Unmatched */
            unmatched?: components["schemas"]["Unmatched"][];
            /** Ticket */
            ticket: string;
            /** Expires At */
            expires_at: number;
        };
        /** ProfileError */
        ProfileError: {
            /** Detail */
            detail: string;
            /** Field */
            field?: string | null;
            /** Candidate Id */
            candidate_id?: string | null;
        };
        /** Result */
        Result: {
            /** Saved */
            saved: string[];
            /** Already Applied */
            already_applied: boolean;
        };
        /** Role */
        Role: {
            /** Start */
            start?: string | null;
            /** End */
            end?: string | null;
            /**
             * Current
             * @default false
             */
            current: boolean;
            /** Employer */
            employer: string;
            /** Title */
            title: string;
        };
        /** RoleInput */
        RoleInput: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "role";
            details: components["schemas"]["Role"];
        };
        /** SavedAchievement */
        SavedAchievement: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Version */
            version: number;
            /**
             * Source Kind
             * @enum {string}
             */
            source_kind: "manual" | "resume";
            /** Source Page */
            source_page?: number | null;
            /** Source Note */
            source_note: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "achievement";
            details: components["schemas"]["Achievement"];
            /**
             * Role Id
             * Format: uuid
             */
            role_id: string;
        };
        /** SavedEducation */
        SavedEducation: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Version */
            version: number;
            /**
             * Source Kind
             * @enum {string}
             */
            source_kind: "manual" | "resume";
            /** Source Page */
            source_page?: number | null;
            /** Source Note */
            source_note: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "education";
            details: components["schemas"]["Education"];
        };
        /** SavedRole */
        SavedRole: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Version */
            version: number;
            /**
             * Source Kind
             * @enum {string}
             */
            source_kind: "manual" | "resume";
            /** Source Page */
            source_page?: number | null;
            /** Source Note */
            source_note: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "role";
            details: components["schemas"]["Role"];
        };
        /** SavedSkill */
        SavedSkill: {
            /**
             * Id
             * Format: uuid
             */
            id: string;
            /** Version */
            version: number;
            /**
             * Source Kind
             * @enum {string}
             */
            source_kind: "manual" | "resume";
            /** Source Page */
            source_page?: number | null;
            /** Source Note */
            source_note: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "skill";
            details: components["schemas"]["Skill"];
        };
        /** Selection */
        Selection: {
            /** Entry */
            entry: components["schemas"]["NewRole"] | components["schemas"]["NewEducation"] | components["schemas"]["NewSkill"] | components["schemas"]["NewAchievement"];
            /** Unknown */
            unknown?: ("start" | "end")[];
            /** Parent Version */
            parent_version?: number | null;
        };
        /** Skill */
        Skill: {
            /** Name */
            name: string;
        };
        /** SkillInput */
        SkillInput: {
            /** Source Note */
            source_note?: string | null;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "skill";
            details: components["schemas"]["Skill"];
        };
        /** Unmatched */
        Unmatched: {
            /** Page */
            page: number;
            /** Text */
            text: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    list_facts_profile_facts_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": (components["schemas"]["SavedRole"] | components["schemas"]["SavedEducation"] | components["schemas"]["SavedSkill"] | components["schemas"]["SavedAchievement"])[];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
        };
    };
    create_fact_profile_facts_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NewRole"] | components["schemas"]["NewEducation"] | components["schemas"]["NewSkill"] | components["schemas"]["NewAchievement"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SavedRole"] | components["schemas"]["SavedEducation"] | components["schemas"]["SavedSkill"] | components["schemas"]["SavedAchievement"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Unprocessable Content */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
        };
    };
    edit_fact_profile_facts__entry_id__put: {
        parameters: {
            query?: never;
            header?: {
                "if-match"?: string | null;
            };
            path: {
                entry_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RoleInput"] | components["schemas"]["EducationInput"] | components["schemas"]["SkillInput"] | components["schemas"]["AchievementInput"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SavedRole"] | components["schemas"]["SavedEducation"] | components["schemas"]["SavedSkill"] | components["schemas"]["SavedAchievement"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Precondition Failed */
            412: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Unprocessable Content */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Precondition Required */
            428: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
        };
    };
    remove_fact_profile_facts__entry_id__delete: {
        parameters: {
            query?: never;
            header?: {
                "if-match"?: string | null;
            };
            path: {
                entry_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            204: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Precondition Failed */
            412: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Unprocessable Content */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Precondition Required */
            428: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
        };
    };
    preview_profile_imports_preview_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/pdf": string;
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Preview"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Content Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Unsupported Media Type */
            415: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Unprocessable Content */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
        };
    };
    confirm_profile_imports_confirm_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Confirmation"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Result"];
                };
            };
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Result"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Not Found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Gone */
            410: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Unprocessable Content */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
            /** @description Service Unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProfileError"];
                };
            };
        };
    };
    health_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
        };
    };
    me_me_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Account"];
                };
            };
            /** @description Authentication required */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Verification unavailable */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
}
