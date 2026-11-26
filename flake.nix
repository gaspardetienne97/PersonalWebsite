{
  description = "Personal website: SvelteKit on Vite+";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    nix-vite-plus.url = "github:ryoppippi/nix-vite-plus";
  };

  outputs =
    { nixpkgs, nix-vite-plus, ... }:
    let
      forAllSystems =
        f:
        nixpkgs.lib.genAttrs [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" ] (
          system: f nixpkgs.legacyPackages.${system}
        );
    in
    {
      packages = forAllSystems (
        pkgs:
        let
          nodejs = pkgs.nodejs_24;
          pnpm = pkgs.pnpm_10;
          site = pkgs.stdenv.mkDerivation (finalAttrs: {
            pname = "personal-website";
            version = "0.1.0";
            src = ./.;

            # Fixed-output, so this hash must be bumped whenever pnpm-lock.yaml
            # changes: if the build fails with a hash mismatch, take the `got:`
            # value from the error. It is the same on every system.
            pnpmDeps = pkgs.fetchPnpmDeps {
              inherit (finalAttrs) pname version src;
              inherit pnpm;
              fetcherVersion = 5;
              hash = "sha256-UaCZx9jBTb9cJfWJcMok6FxdzJbZeH8/13ld8vSsTO0=";
            };

            nativeBuildInputs = [
              nodejs
              pnpm
              pkgs.pnpmConfigHook
              pkgs.makeWrapper
            ];

            env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";

            # Not `pnpm run prepare`: that also runs `vp config`, which only
            # installs git hooks.
            buildPhase = ''
              runHook preBuild
              pnpm run i18n
              pnpm run build
              runHook postBuild
            '';

            # Every package is a devDependency, so adapter-node bundles them all
            # into build/ and the server needs no node_modules.
            installPhase = ''
              runHook preInstall
              mkdir -p $out/lib
              cp -R build $out/lib/build
              echo '{ "type": "module" }' > $out/lib/package.json
              makeWrapper ${pkgs.lib.getExe nodejs} $out/bin/personal-website \
                --chdir $out/lib --add-flags $out/lib/build/index.js
              runHook postInstall
            '';

            meta.mainProgram = "personal-website";
          });
        in
        {
          default = site;
          web = site;
        }
      );

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.nodejs_24
            pkgs.pnpm_10
            nix-vite-plus.packages.${pkgs.stdenv.hostPlatform.system}.vp
          ];
        };
      });
    };
}
