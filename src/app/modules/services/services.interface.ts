export interface IService {
  subject: string;
  message: string;
  document?: string[]; // URL of the uploaded document (image or PDF)
  createdAt?: Date;
  updatedAt?: Date;
}