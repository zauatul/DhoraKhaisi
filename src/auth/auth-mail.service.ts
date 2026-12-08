import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class AuthMailService implements OnModuleInit {

    constructor(
        private readonly configService: ConfigService,
    ) {}

    async onModuleInit() {
        await this.testConnection();
    }

    async testConnection() {
    try {
        const transporter = this.createTransporter();

        await transporter.verify();

        console.log('SMTP connection successful');

    } catch (error) {
        if (error instanceof Error) {
            console.error(error.message);
        }
    }
}





    private createTransporter() {

        const secure =
            this.configService.get<string>(
                'SMTP_SECURE',
            ) === 'true';

        return nodemailer.createTransport({
            host: this.configService.getOrThrow<string>(
                'SMTP_HOST',
            ),
            port: Number(
                this.configService.getOrThrow(
                    'SMTP_PORT',
                ),
            ),
            secure,
            requireTLS: !secure,
            auth: {
                user: this.configService.getOrThrow<string>(
                    'SMTP_USER',
                ),
                pass: this.configService.getOrThrow<string>(
                    'SMTP_PASSWORD',
                ),
            },
        });
    }

    

    async sendVerificationEmail(
        email: string,
        token: string,
    ) {

        const url = new URL(
            '/verify-email',
            this.configService.getOrThrow<string>(
                'FRONTEND_URL',
            ),
        );

        url.hash = new URLSearchParams({
            token,
        }).toString();

        await this.createTransporter().sendMail({
            from: this.configService.getOrThrow<string>(
                'MAIL_FROM',
            ),
            to: email,
            subject: 'Verify your DhoraKhaisi account',
            text: `Verify your email using this link:

            ${url.toString()}

            This link expires in 24 hours.`,
        });
    }



    async sendPasswordResetEmail(
        email: string,
        token: string,
    ) {

        const url = new URL(
            '/reset-password',
            this.configService.getOrThrow<string>(
                'FRONTEND_URL',
            ),
        );

        url.hash = new URLSearchParams({
            token,
        }).toString();

        await this.createTransporter().sendMail({
            from: this.configService.getOrThrow<string>(
                'MAIL_FROM',
            ),
            to: email,
            subject: 'Reset your DhoraKhaisi password',
            text: `Reset your password using this link:

            ${url.toString()}

            This link expires in 15 minutes.
            Ignore this email if you did not request a password reset.`,
        });
    }
}