use log::error;

mod query;

use dailp_graphql::service_integrations::cognito;

use {
    dailp::async_graphql::{
        dataloader::DataLoader,
        http::{playground_source, GraphQLPlaygroundConfig},
        EmptySubscription, Schema,
    },
    dailp::auth::UserInfo,
    tide::{
        http::headers::HeaderValue,
        http::mime,
        security::{CorsMiddleware, Origin},
        Body, Endpoint, Response, StatusCode,
    },
};

use dailp::async_graphql::extensions::ApolloTracing;

#[tokio::main]
async fn main() -> tide::Result<()> {
    dotenv::dotenv().ok();
    pretty_env_logger::init();
    let mut app = tide::new();

    // create verifier for cognito
    let verifier = if matches!(std::env::var("TF_STAGE").as_deref(), Ok("staging")) {
        Some(
            cognito::Verifier::from_env()
                .map_err(|err| tide::Error::new(StatusCode::InternalServerError, err))?,
        )
    } else {
        None
    };
    // create schema
    let schema = Schema::build(query::Query, query::Mutation, EmptySubscription)
        .extension(ApolloTracing)
        .data(DataLoader::new(
            dailp::Database::connect(None)?,
            tokio::spawn,
        ))
        .finish();

    let authed_schema = Schema::build(query::Query, query::Mutation, EmptySubscription)
        .extension(ApolloTracing)
        .data(DataLoader::new(
            dailp::Database::connect(None)?,
            tokio::spawn,
        ))
        .finish();

    let cors = CorsMiddleware::new()
        .allow_methods("GET, POST, OPTIONS".parse::<HeaderValue>().unwrap())
        .allow_origin(Origin::from("*"))
        .allow_headers(
            "Authorization, content-type"
                .parse::<HeaderValue>()
                .unwrap(),
        )
        .allow_credentials(true);

    app.with(cors);

    // add tide endpoint
    app.at("/graphql").post(async_graphql_tide::graphql(schema));

    app.at("/graphql-edit").post(AuthedEndpoint::new(
        authed_schema,
        dailp::Database::connect(None)?,
        verifier,
    ));

    // enable graphql playground
    app.at("/graphql").get(|_| async move {
        Ok(Response::builder(StatusCode::Ok)
            .body(Body::from_string(playground_source(
                // note that the playground needs to know
                // the path to the graphql endpoint
                GraphQLPlaygroundConfig::new("/graphql"),
            )))
            .content_type(mime::HTML)
            .build())
    });
    app.at("/graphql-edit").get(|_| async move {
        Ok(Response::builder(StatusCode::Ok)
            .body(Body::from_string(playground_source(
                // note that the playground needs to know
                // the path to the graphql endpoint
                GraphQLPlaygroundConfig::new("/graphql-edit"),
            )))
            .content_type(mime::HTML)
            .build())
    });

    app.at("/healthz").get(|_| async { Ok("ok\n") });

    let bind_address =
        std::env::var("GRAPHQL_SERVER_ADDRESS").unwrap_or("127.0.0.1:8080".to_string());
    Ok(app.listen(bind_address).await?)
}

struct AuthedEndpoint {
    schema: Schema<query::Query, query::Mutation, EmptySubscription>,
    database: dailp::Database,
    verifier: Option<cognito::Verifier>,
}

impl AuthedEndpoint {
    fn new(
        schema: Schema<query::Query, query::Mutation, EmptySubscription>,
        database: dailp::Database,
        verifier: Option<cognito::Verifier>,
    ) -> Self {
        Self {
            schema,
            database,
            verifier,
        }
    }
}

#[async_trait::async_trait]
impl Endpoint<()> for AuthedEndpoint {
    async fn call(&self, req: tide::Request<()>) -> tide::Result {
        let authorization = req
            .header("Authorization")
            .and_then(|values| values.iter().next());

        let user: Option<UserInfo> = match authorization {
            Some(value) => {
                cognito::user_info_from_authorization(value.as_str(), self.verifier.as_ref())
                    .await
                    .inspect_err(|err| error!("{err:?}"))
                    .ok()
            }
            None => None,
        };

        if let Some(user_id) = user.as_ref().map(|u| u.id) {
            self.database.upsert_dailp_user(user_id).await?;
        }

        let req = async_graphql_tide::receive_request(req).await?;
        let req = if let Some(user) = user {
            req.data(user)
        } else {
            req
        };

        let gql_resp = self.schema.execute(req).await;

        return async_graphql_tide::respond(gql_resp);
    }
}
