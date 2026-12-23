const repository = process.env.GITHUB_REPOSITORY?.split("/")[1];
export default {
  output: "export",
  basePath: process.env.GITHUB_ACTIONS === "true" && repository ? `/${repository}` : "",
  env: { NEXT_PUBLIC_STATIC_STUDIO: "1" },
};
