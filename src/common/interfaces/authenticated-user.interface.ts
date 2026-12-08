import { UserRole } from '../enums/user-role.enum.js';

export interface AuthenticatedUser {
    id: string;
    email: string;
    role: UserRole;
    sessionId: string;
    isEmailVerified: boolean;
}