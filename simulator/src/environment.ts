/** False on the development server, true in the version for a web space. */
export const isPublishedPage = process.env.NODE_ENV === "production";
