{
  description = "Personal website: SvelteKit on Vite+";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs =
    { nixpkgs, ... }:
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
              hash = "sha256-jHaNEBPgzYvlDPJOGAqUpNPV1VZyT0OXei4CAzszDaQ=";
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

              # The schema lives in TypeScript with no generated migrations, and
              # drizzle-kit does not ship (no node_modules), so write the
              # schema's SQL now. The deploy applies it with psql to a database
              # that has no tables yet; a schema CHANGE stays a deliberate
              # `pnpm db:push`. export never connects; the config only insists
              # that DATABASE_URL is set.
              DATABASE_URL=postgresql://unused/build node_modules/.bin/drizzle-kit export > schema.sql
              grep -q 'CREATE TABLE "auth_verification"' schema.sql
              runHook postBuild
            '';

            # Every package is a devDependency, so adapter-node bundles them all
            # into build/ and the server needs no node_modules.
            installPhase = ''
              runHook preInstall
              mkdir -p $out/lib
              cp -R build $out/lib/build
              install -m 444 schema.sql $out/lib/schema.sql
              echo '{ "type": "module" }' > $out/lib/package.json
              makeWrapper ${pkgs.lib.getExe nodejs} $out/bin/personal-website \
                --chdir $out/lib --add-flags $out/lib/build/index.js

              # The nightly MuseScore download (scripts/fetch-daily.sh), shipped
              # here so the server's timer runs the same revision as the site.
              # Laid out like the repo, so the scripts' relative paths hold. No
              # scores: they are copyrighted and live in MUSIC_SCORES_DIR.
              scores=$out/lib/scores
              install -Dm444 -t $scores/scripts scripts/fetch-scores.mjs
              install -Dm555 -t $scores/scripts scripts/fetch-daily.sh
              install -Dm444 -t $scores/packages/music-core/src/data/paths \
                packages/music-core/src/data/paths/*.json
              makeWrapper $scores/scripts/fetch-daily.sh $out/bin/woodshed-fetch-scores \
                --prefix PATH : ${
                  pkgs.lib.makeBinPath [
                    nodejs
                    pkgs.coreutils
                    pkgs.gnugrep
                    pkgs.gnused
                  ]
                }
              # One path at a time, e.g. `woodshed-fetch-scores-path --path guitar --dry`.
              makeWrapper ${pkgs.lib.getExe nodejs} $out/bin/woodshed-fetch-scores-path \
                --add-flags $scores/scripts/fetch-scores.mjs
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

      # vp is the repo's own (vite-plus in package.json, after `pnpm install`), so
      # it always matches the version the repo pins. nix-vite-plus packaged an
      # older vp (0.1.x against the repo's 1.7.0) whose build aborted on Linux.
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [
            pkgs.nodejs_24
            pkgs.pnpm_10
          ];
          shellHook = ''
            root=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
            export PATH="$root/node_modules/.bin:$PATH"
            [ -x "$root/node_modules/.bin/vp" ] || echo "vp comes from node_modules: run pnpm install" >&2
          '';
        };
      });
    };
}
