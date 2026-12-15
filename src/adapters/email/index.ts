export interface EmailAdapter {
  send(message: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<string>;
}
