export default {
  transpilePackages: ["@cortex/core", "@cortex/adapters", "@cortex/classifier", "@cortex/obsidian"],
  webpack(config) {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".jsx": [".tsx", ".jsx"],
    };
    return config;
  },
};
