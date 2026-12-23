import { NextAuthOptions, getServerSession } from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import CredentialsProvider from 'next-auth/providers/credentials';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { Permission } from '@prisma/client';

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma) as any,
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        pin: { label: 'PIN', type: 'text' },
        rememberMe: { label: 'Remember me', type: 'checkbox' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('INVALID_CREDENTIALS');
        }

        // Get tenant from request or use default
        const tenant = await prisma.tenant.findFirst({
          where: { slug: 'demo' },
        });

        if (!tenant) {
          throw new Error('TENANT_NOT_FOUND');
        }

        const user = await prisma.user.findUnique({
          where: {
            tenantId_email: {
              tenantId: tenant.id,
              email: credentials.email as string,
            },
          },
          include: {
            employee: {
              include: {
                role: {
                  include: {
                    permissions: true,
                  },
                },
                branch: true,
              },
            },
          },
        });

        if (!user || !user.passwordHash) {
          throw new Error('INVALID_CREDENTIALS');
        }

        if (!user.isActive) {
          throw new Error('ACCOUNT_DISABLED');
        }

        const isValid = await bcrypt.compare(
          credentials.password as string,
          user.passwordHash
        );

        if (!isValid) {
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedAttempts: { increment: 1 },
              lockedUntil: user.failedAttempts >= 9 ? new Date(Date.now() + 30 * 60 * 1000) : null,
            },
          });
          throw new Error('INVALID_CREDENTIALS');
        }

        await prisma.user.update({
          where: { id: user.id },
          data: {
            failedAttempts: 0,
            lockedUntil: null,
            lastLoginAt: new Date(),
          },
        });

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          tenantId: user.tenantId,
          employeeId: user.employee?.id,
          role: user.employee?.role?.name,
          permissions: user.employee?.role?.permissions.map((p) => p.permission) ?? [],
          branchId: user.employee?.branchId ?? undefined,
          branchIds: user.employee?.branchId ? [user.employee.branchId] : [],
        };
      },
    }),
    CredentialsProvider({
      id: 'pin',
      name: 'pin',
      credentials: {
        pin: { label: 'PIN', type: 'text' },
        employeeCode: { label: 'Employee Code', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials?.pin || !credentials?.employeeCode) {
          throw new Error('INVALID_CREDENTIALS');
        }

        const tenant = await prisma.tenant.findFirst({
          where: { slug: 'demo' },
        });

        if (!tenant) {
          throw new Error('TENANT_NOT_FOUND');
        }

        const employee = await prisma.employee.findFirst({
          where: {
            employeeCode: credentials.employeeCode as string,
            tenantId: tenant.id,
          },
          include: {
            user: true,
            role: {
              include: {
                permissions: true,
              },
            },
            branch: true,
          },
        });

        if (!employee || !employee.pinHash || !employee.isActive) {
          throw new Error('INVALID_CREDENTIALS');
        }

        if (employee.terminationDate && employee.terminationDate < new Date()) {
          throw new Error('ACCOUNT_DISABLED');
        }

        const isValid = await bcrypt.compare(
          credentials.pin as string,
          employee.pinHash
        );

        if (!isValid) {
          throw new Error('INVALID_CREDENTIALS');
        }

        if (!employee.user || !employee.user.isActive) {
          throw new Error('ACCOUNT_DISABLED');
        }

        await prisma.user.update({
          where: { id: employee.userId! },
          data: { lastLoginAt: new Date() },
        });

        return {
          id: employee.userId!,
          email: employee.user!.email,
          name: `${employee.firstName} ${employee.lastName}`,
          tenantId: employee.tenantId,
          employeeId: employee.id,
          role: employee.role?.name,
          permissions: employee.role?.permissions.map((p) => p.permission) ?? [],
          branchId: employee.branchId ?? undefined,
          branchIds: employee.branchId ? [employee.branchId] : [],
          isPinLogin: true,
        };
      },
    }),
  ],
  callbacks: {
    async redirect({ url, baseUrl }) {
      // Never land on "/" (no page exists there) or off-site.
      if (url.startsWith('/')) {
        if (url === '/' || url.startsWith('//')) return `${baseUrl}/dashboard`;
        return `${baseUrl}${url}`;
      }
      if (url.startsWith(baseUrl)) {
        return new URL(url).pathname === '/' ? `${baseUrl}/dashboard` : url;
      }
      return `${baseUrl}/dashboard`;
    },
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.tenantId = (user as any).tenantId;
        token.employeeId = (user as any).employeeId;
        token.role = (user as any).role;
        token.permissions = (user as any).permissions;
        token.branchId = (user as any).branchId;
        token.branchIds = (user as any).branchIds;
        token.isPinLogin = (user as any).isPinLogin;
      }

      if (trigger === 'update' && session) {
        token.permissions = session.permissions ?? token.permissions;
        token.branchId = session.branchId ?? token.branchId;
        token.branchIds = session.branchIds ?? token.branchIds;
      }

      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: token.id as string,
        email: token.email as string,
        name: token.name as string,
        image: token.image as string,
        tenantId: token.tenantId as string,
        employeeId: token.employeeId as string,
        role: token.role as string,
        permissions: token.permissions as Permission[],
        branchId: token.branchId as string,
        branchIds: token.branchIds as string[],
        isPinLogin: token.isPinLogin as boolean,
      };
      return session;
    },
  },
  events: {
    async signIn({ user, isNewUser }) {
      await prisma.auditLog.create({
        data: {
          tenantId: (user as any).tenantId,
          userId: user.id,
          action: 'LOGIN',
          entityType: 'User',
          entityId: user.id,
          metadata: { isNewUser },
        },
      });
    },
    async signOut({ token }) {
      await prisma.auditLog.create({
        data: {
          tenantId: token.tenantId as string,
          userId: token.id as string,
          action: 'LOGOUT',
          entityType: 'User',
          entityId: token.id as string,
        },
      });
    },
  },
  debug: process.env.NODE_ENV === 'development',
  secret: process.env.NEXTAUTH_SECRET,
};

/** Server-side session getter used by server actions. */
export const auth = () => getServerSession(authOptions);

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  image?: string;
  tenantId: string;
  employeeId: string;
  role: string;
  permissions: Permission[];
  branchId: string;
  branchIds: string[];
  isPinLogin: boolean;
};

declare module 'next-auth' {
  interface Session {
    user: SessionUser;
  }

  interface User {
    tenantId: string;
    employeeId?: string;
    role?: string;
    permissions?: Permission[];
    branchId?: string;
    branchIds?: string[];
    isPinLogin?: boolean;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    tenantId: string;
    employeeId?: string;
    role?: string;
    permissions?: Permission[];
    branchId?: string;
    branchIds?: string[];
    isPinLogin?: boolean;
  }
}